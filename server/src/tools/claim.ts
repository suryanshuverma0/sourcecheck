/**
 * check_claim: retrieves what a cited source actually says about a claim. It finds the passages
 * of the source (abstract and, where legally open, full text) most relevant to the claim, and
 * checks whether the claim's numbers appear in the source. It does not decide whether the source
 * supports the claim: the caller judges that from the quoted passages, and labels it as judgment.
 */
import type { Deps } from '../deps.js';
import { describeError } from '../net/errors.js';
import { normalizeDoi } from '../match/normalize.js';
import { abstractByDoi } from '../sources/openaccess.js';
import type { SourceStatus } from '../sources/types.js';
import { sanitizeUntrusted } from '../text/sanitize.js';
import { fetchDocument, retrieveByDoi } from './web.js';

export interface Passage {
  untrusted_text: string;
  from: 'abstract' | 'full_text' | 'page';
  relevance: number;
  matched_terms: string[];
}

export interface NumberCheck {
  value: string;
  found: boolean;
  untrusted_context?: string;
}

export interface ClaimResult {
  status: 'evidence' | 'unavailable';
  scope: 'abstract' | 'full_text' | 'abstract_and_full_text' | 'page' | 'none';
  passages: Passage[];
  numbers: NumberCheck[];
  claim_terms_found: number;
  claim_terms_total: number;
  retrieved_from: Array<{ url: string; kind: string }>;
  injection_suspected?: boolean;
  note: string;
  sources_checked: SourceStatus[];
}

const STOP = new Set(
  'a an the and or but of in on at to for with by from as is are was were be been being this that these those it its their there which who whom whose what when where why how than then so such not no nor can could may might must shall should will would do does did has have had into over under about after before between during through also more most less least very our we they he she his her them us you your i'.split(' '),
);

/** Crude English stemmer: enough to match "increases/increased/increasing" and "studies/study". */
function stem(w: string): string {
  if (w.length <= 4) return w;
  return w
    .replace(/ies$/, 'y')
    .replace(/(?<=.{3})(ational|ations|ation|ating|ated|ates|ate|ments|ment|ness|ities|ity|ing|edly|ed|ly|es|s)$/, '');
}

function terms(s: string): string[] {
  return (s.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').match(/[\p{L}][\p{L}\p{N}-]*/gu) ?? [])
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map(stem);
}

function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\b(e\.g|i\.e|et al|vs|cf|Fig|Figs|No|Vol|pp|approx|ca)\./gi, '$1․')
    .split(/(?<=[.!?])\s+(?=[\p{Lu}\d("[])/u)
    .map((s) => s.replace(/․/g, '.').trim())
    .filter((s) => s.length > 20 && s.length < 1500);
}

/** Numbers as written in a claim ("45%", "3.2-fold", "1,200", "0.05"), normalized for matching. */
export function claimNumbers(claim: string): string[] {
  const out = new Set<string>();
  for (const m of claim.matchAll(/(?<![\w.\-–])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(\s?%|\s?percent| per ?cent)?/gi)) {
    const n = m[1]!.replace(/,/g, '');
    // Years and citation markers are not claims about results.
    if (/^(1[6-9]|20)\d\d$/.test(n) && !m[2]) continue;
    if (n.length === 1 && !m[2]) continue;
    out.add(m[2] ? `${n}%` : n);
  }
  return [...out].slice(0, 10);
}

const UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** Rewrites spelled-out numbers below 100 as digits ("Thirty-six percent" -> "36 percent"), keeping offsets close. */
export function digitizeNumberWords(text: string): string {
  return text.replace(
    new RegExp(`\\b(?:(${TENS.slice(2).join('|')})(?:[- ](${UNITS.slice(1, 10).join('|')}))?|(${UNITS.join('|')}))\\b(?=\\s+(?:percent|per cent|%))`, 'gi'),
    (_m, tens?: string, unit?: string, small?: string) =>
      String(small ? UNITS.indexOf(small.toLowerCase()) : TENS.indexOf(tens!.toLowerCase()) * 10 + (unit ? UNITS.indexOf(unit.toLowerCase()) : 0)),
  );
}

function findNumber(value: string, rawText: string): string | undefined {
  const text = value.endsWith('%') ? digitizeNumberWords(rawText) : rawText;
  const n = value.replace('%', '');
  const pct = value.endsWith('%');
  const esc = n.replace('.', '\\.');
  const withCommas = n.length > 3 && !n.includes('.') ? n.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : n;
  const re = new RegExp(`(?<![\\d.,])(${esc}|${withCommas.replace(/[.,]/g, '\\$&')})(?![\\d])${pct ? '\\s?(%|percent|per ?cent)' : ''}`, 'i');
  const m = re.exec(text);
  if (!m) return undefined;
  return text.slice(Math.max(0, m.index - 140), m.index + 140);
}

interface Doc {
  text: string;
  from: Passage['from'];
}

/** BM25 over sentences, with one sentence of following context. */
export function rankPassages(claim: string, docs: Doc[], k = 5): { passages: Passage[]; termsFound: number; termsTotal: number } {
  const q = [...new Set(terms(claim))];
  const nums = claimNumbers(claim);
  const units = docs.flatMap((d) => {
    const ss = sentences(d.text);
    return ss.map((s, i) => ({ s, next: ss[i + 1], from: d.from, t: terms(s) }));
  });
  if (!units.length || !q.length) return { passages: [], termsFound: 0, termsTotal: q.length };
  const df = new Map<string, number>();
  for (const u of units) for (const t of new Set(u.t)) df.set(t, (df.get(t) ?? 0) + 1);
  const N = units.length;
  const avg = units.reduce((a, u) => a + u.t.length, 0) / N;
  const k1 = 1.2;
  const b = 0.75;
  const scored = units.map((u) => {
    const tf = new Map<string, number>();
    for (const t of u.t) tf.set(t, (tf.get(t) ?? 0) + 1);
    let score = 0;
    const matched: string[] = [];
    for (const t of q) {
      const f = tf.get(t);
      if (!f) continue;
      matched.push(t);
      const idf = Math.log(1 + (N - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
      score += (idf * f * (k1 + 1)) / (f + k1 * (1 - b + (b * u.t.length) / avg));
    }
    // A sentence that contains one of the claim's numbers is very likely the one that matters.
    for (const n of nums) if (findNumber(n, u.s)) score *= 1.6;
    return { u, score, matched };
  });
  scored.sort((a, b2) => b2.score - a.score);
  const top = scored.filter((x) => x.score > 0).slice(0, k);
  // Abstracts state the main findings: always include the best abstract sentence.
  const bestAbs = scored.find((x) => x.score > 0 && x.u.from === 'abstract');
  if (bestAbs && !top.includes(bestAbs)) top.splice(Math.min(1, top.length), 0, bestAbs), top.length = Math.min(top.length, k);
  const max = top[0]?.score || 1;
  const found = new Set(scored.filter((x) => x.score > 0).flatMap((x) => x.matched));
  return {
    passages: top.map((x) => ({
      untrusted_text: x.u.next && x.u.s.length < 300 ? `${x.u.s} ${x.u.next}` : x.u.s,
      from: x.u.from,
      relevance: Math.round((x.score / max) * 100) / 100,
      matched_terms: x.matched,
    })),
    termsFound: found.size,
    termsTotal: q.length,
  };
}

const FULL_TEXT_BUDGET_MS = 35_000;

export async function checkClaim(deps: Deps, claim: string, source: string): Promise<ClaimResult> {
  const statuses: SourceStatus[] = [];
  const docs: Doc[] = [];
  const retrieved: Array<{ url: string; kind: string }> = [];
  const src = source.trim();
  const isDoi = /^(https?:\/\/)?(dx\.)?doi\.org\//i.test(src) || /^10\.\d{4,9}\//.test(src) || /^doi:/i.test(src);

  if (isDoi) {
    const doi = normalizeDoi(src)!;
    try {
      const abs = await abstractByDoi(deps, doi);
      if (abs) {
        docs.push({ text: abs.text, from: 'abstract' });
        retrieved.push({ url: abs.url, kind: 'abstract' });
        statuses.push({ name: abs.source, status: 'ok', detail: 'Abstract' });
      } else statuses.push({ name: 'europepmc', status: 'no_match', detail: 'No abstract in Europe PMC or OpenAlex' });
    } catch (err) {
      statuses.push({ name: 'europepmc', status: 'error', detail: `Abstract: ${describeError(err)}` });
    }
    // The abstract is enough when it already contains the claim's terms and numbers.
    const absText = docs[0]?.text ?? '';
    const covered =
      absText &&
      rankPassages(claim, [{ text: absText, from: 'abstract' }]).termsFound >= 0.8 * Math.max(1, new Set(terms(claim)).size) &&
      claimNumbers(claim).every((n) => findNumber(n, absText));
    const full = covered
      ? undefined
      : await Promise.race([
          retrieveByDoi(deps, doi, statuses),
          new Promise<undefined>((r) => setTimeout(() => {
            statuses.push({ name: 'web', status: 'skipped', detail: `Full text took longer than ${FULL_TEXT_BUDGET_MS / 1000} s; used what was retrieved` });
            r(undefined);
          }, FULL_TEXT_BUDGET_MS).unref()),
        ]);
    if (covered) statuses.push({ name: 'web', status: 'skipped', detail: 'The abstract covers the claim; full text not needed' });
    if (full && full.text.length > 3000) {
      docs.push({ text: full.text, from: 'full_text' });
      retrieved.push({ url: full.url, kind: full.kind });
    }
  } else {
    try {
      const page = await fetchDocument(deps, src);
      docs.push({ text: page.text, from: page.kind === 'html' ? 'page' : 'full_text' });
      retrieved.push({ url: page.url, kind: page.kind });
      statuses.push({ name: 'web', status: 'ok', detail: page.url });
    } catch (err) {
      statuses.push({ name: 'web', status: 'error', detail: describeError(err) });
    }
  }

  const nums = claimNumbers(claim);
  if (!docs.length) {
    return {
      status: 'unavailable',
      scope: 'none',
      passages: [],
      numbers: nums.map((value) => ({ value, found: false })),
      claim_terms_found: 0,
      claim_terms_total: terms(claim).length,
      retrieved_from: [],
      note: 'Neither an abstract nor an open-access full text could be retrieved, so the claim cannot be checked against the source automatically.',
      sources_checked: statuses,
    };
  }

  const hasAbs = docs.some((d) => d.from === 'abstract');
  const hasFull = docs.some((d) => d.from === 'full_text');
  const scope: ClaimResult['scope'] = hasAbs && hasFull ? 'abstract_and_full_text' : hasFull ? 'full_text' : hasAbs ? 'abstract' : 'page';
  const ranked = rankPassages(claim, docs);
  let injection = false;
  const passages = ranked.passages.map((p) => {
    const s = sanitizeUntrusted(p.untrusted_text, 600);
    injection ||= s.injectionSuspected;
    return { ...p, untrusted_text: s.text };
  });
  const allText = docs.map((d) => d.text).join('\n');
  const numbers = nums.map((value) => {
    const ctx = findNumber(value, allText);
    if (!ctx) return { value, found: false };
    const s = sanitizeUntrusted(ctx, 300);
    injection ||= s.injectionSuspected;
    return { value, found: true, untrusted_context: s.text };
  });
  const notes: string[] = [];
  if (scope === 'abstract') notes.push('Only the abstract was available; a claim missing from it may still be in the full text, so absence is not evidence against the claim.');
  if (numbers.some((n) => !n.found)) notes.push(`Not found in the retrieved text: ${numbers.filter((n) => !n.found).map((n) => n.value).join(', ')}.`);
  notes.push('Judge support from the passages below; they are the source\'s own words, ranked by overlap with the claim.');
  return {
    status: 'evidence',
    scope,
    passages,
    numbers,
    claim_terms_found: ranked.termsFound,
    claim_terms_total: ranked.termsTotal,
    retrieved_from: retrieved,
    injection_suspected: injection || undefined,
    note: notes.join(' '),
    sources_checked: statuses,
  };
}
