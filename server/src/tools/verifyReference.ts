import type { Deps } from '../deps.js';
import { describeError } from '../net/errors.js';
import { contentTokens, extractDoi, normalizeDoi } from '../match/normalize.js';
import {
  confidence,
  differences,
  scoreCandidate,
  T,
  type CitedReference,
  type Difference,
  type Scored,
} from '../match/score.js';
import { crossrefByDoi, crossrefSearch } from '../sources/crossref.js';
import { openAlexByDoi, openAlexSearch } from '../sources/openalex.js';
import { pubmedSearch, pubmedTerm } from '../sources/pubmed.js';
import type { SourceName, SourceStatus, WorkRecord } from '../sources/types.js';
import { formatCitation, type CitationStyle } from '../cite/format.js';
import { cleanField } from '../text/sanitize.js';
import { checkRetraction, type RetractionResult } from './retraction.js';

export type Verdict = 'VERIFIED' | 'MISMATCH' | 'NOT_FOUND' | 'RETRACTED' | 'DEAD_LINK' | 'UNCHECKABLE';

export interface MatchedRecord {
  source: SourceName;
  record_url: string;
  doi?: string;
  title: string;
  authors: string[];
  year?: number;
  journal?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  type: string;
}

export interface VerifyResult {
  verdict: Verdict;
  confidence: number;
  reason: string;
  matched?: MatchedRecord;
  differences: Difference[];
  retraction?: Pick<RetractionResult, 'status' | 'reason' | 'notices'>;
  corrected_citation?: string;
  closest_candidate?: MatchedRecord & { title_similarity: number };
  sources_checked: SourceStatus[];
}

export function toMatched(rec: WorkRecord): MatchedRecord {
  const names = rec.authors.slice(0, 10).map((a) => cleanField(a.given ? `${a.family}, ${a.given}` : a.family, 120));
  if (rec.authors.length > 10) names.push(`et al. (${rec.authors.length} authors)`);
  return {
    source: rec.source,
    record_url: rec.recordUrl,
    doi: rec.doi,
    title: cleanField(rec.title, 500),
    authors: names,
    year: rec.year,
    journal: rec.journal ? cleanField(rec.journal, 300) : undefined,
    volume: rec.volume ? cleanField(rec.volume, 40) : undefined,
    issue: rec.issue ? cleanField(rec.issue, 40) : undefined,
    pages: rec.pages ? cleanField(rec.pages, 40) : undefined,
    type: rec.type,
  };
}

const BOOK_CUE = /\b(press|publishers?|publishing|books|isbn|edition|ed\.|eds\.)\b|&\s*\w+\s*\.?$/i;

const NON_INDEXED_HINT =
  /\b(press|publishers?|isbn|edition|ed\.|eds\.|report|white ?paper|retrieved|available at|accessed|blog|website|newspaper|magazine|thesis|dissertation|working paper|act of|statute|v\.|court)\b|https?:\/\//i;

const SOURCE_LABEL: Record<string, string> = { crossref: 'Crossref', openalex: 'OpenAlex', pubmed: 'PubMed' };

class Lookup {
  readonly statuses: SourceStatus[] = [];
  readonly pool: Scored[] = [];

  constructor(private readonly ref: CitedReference) {}

  private setStatus(s: SourceStatus): void {
    const existing = this.statuses.find((x) => x.name === s.name);
    if (!existing) {
      this.statuses.push(s);
      return;
    }
    // An error on any call from a source is kept; otherwise the best outcome wins.
    if (existing.status === 'error') return;
    if (s.status === 'error' || (s.status === 'ok' && existing.status === 'no_match')) Object.assign(existing, s);
  }

  /** Queries one source; returns every accepted candidate. */
  async run(name: SourceName, fn: () => Promise<WorkRecord[]>, viaDoi = false): Promise<Scored[]> {
    let recs: WorkRecord[];
    try {
      recs = await fn();
    } catch (err) {
      this.setStatus({ name, status: 'error', detail: describeError(err) });
      return [];
    }
    const scored = recs.map((r) => scoreCandidate(this.ref, r, viaDoi));
    this.pool.push(...scored);
    const accepted = scored.filter((s) => s.accepted);
    this.setStatus({ name, status: accepted.length ? 'ok' : 'no_match', detail: recs.length ? undefined : 'No records returned' });
    return accepted;
  }

  get anyError(): boolean {
    return this.statuses.some((s) => s.status === 'error');
  }
}

function tooLittle(ref: CitedReference, doi: string | undefined): string | undefined {
  if (doi) return undefined;
  const titleWords = contentTokens(ref.title ?? '').length;
  const rawWords = contentTokens(ref.raw).length;
  const hasSupport = (ref.authors?.length ?? 0) > 0 || ref.year !== undefined;
  if (!ref.title && rawWords < 4) return 'The citation is too short to look up (no DOI and fewer than four words).';
  if (ref.title && titleWords < 2 && !hasSupport) return 'The title is too short to identify the work, and no authors, year or DOI were given.';
  return undefined;
}

export async function verifyReference(deps: Deps, input: CitedReference, style: CitationStyle = 'apa'): Promise<VerifyResult> {
  const doi = normalizeDoi(input.doi) ?? extractDoi(input.raw);
  const ref: CitedReference = { ...input, doi, title: input.title?.trim() || undefined };

  const little = tooLittle(ref, doi);
  if (little) return { verdict: 'UNCHECKABLE', confidence: 0, reason: little, differences: [], sources_checked: [] };

  const L = new Lookup(ref);
  let accepted: Scored | undefined;
  let doiRecord: Scored | undefined;
  let doiUnregistered = false;

  // 1. Direct DOI lookup.
  if (doi) {
    accepted = (await L.run('crossref', async () => {
      const { record } = await crossrefByDoi(deps, doi);
      return record ? [record] : [];
    }, true))[0];
    doiRecord = L.pool.find((s) => s.record.doi === doi);
    if (!doiRecord) {
      accepted = (await L.run('openalex', async () => {
        const { record } = await openAlexByDoi(deps, doi);
        return record ? [record] : [];
      }, true))[0];
      doiRecord = L.pool.find((s) => s.record.doi === doi);
      if (!doiRecord && !L.anyError) doiUnregistered = true;
    }
  }

  // 2. Bibliographic search. Stop at the first clean match; when the best match so far has major
  //    differences, keep looking: another database may hold the original (e.g. a conference paper
  //    re-registered years later under a new DOI).
  const bookCue = !ref.journal && BOOK_CUE.test(ref.raw);
  // Ranking among accepted candidates, most important first.
  const rankKey = (s: Scored): number[] => {
    const d = differences(ref, s);
    return [
      -d.filter((x) => x.severity === 'major').length,
      bookCue && s.record.type === 'book' ? 1 : 0,
      d.some((x) => x.field === 'journal') ? 0 : 1, // the cited venue agrees
      Math.floor(Math.log10((s.record.citedBy ?? 0) + 1)), // canonical record over a little-cited reprint
      -d.length,
      Math.round(s.score * 20) / 20,
      s.record.citedBy ?? 0,
    ];
  };
  const majorCount = (s: Scored) => differences(ref, s).filter((d) => d.severity === 'major').length;
  const better = (a: Scored | undefined, b: Scored | undefined): Scored | undefined => {
    if (!a) return b;
    if (!b) return a;
    // The same work from two databases: Crossref is the registration agency, so its record wins.
    if (a.record.doi && a.record.doi === b.record.doi && a.record.source !== b.record.source) {
      return a.record.source === 'crossref' ? a : b.record.source === 'crossref' ? b : a;
    }
    const ka = rankKey(a);
    const kb = rankKey(b);
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i]! > kb[i]! ? a : b;
    return a;
  };
  const settled = () => accepted !== undefined && (accepted.doiMatch === true || majorCount(accepted) === 0);
  const searches: Array<[SourceName, () => Promise<WorkRecord[]>, boolean]> = [
    ['crossref', () => crossrefSearch(deps, ref), true],
    ['crossref', () => crossrefSearch(deps, ref, true), Boolean(ref.title)],
    ['openalex', () => openAlexSearch(deps, ref), true],
    ['pubmed', () => pubmedSearch(deps, ref), Boolean(pubmedTerm(ref))],
  ];
  for (const [name, fn, enabled] of searches) {
    if (settled()) break;
    if (!enabled) continue;
    for (const cand of await L.run(name, fn)) accepted = better(accepted, cand);
  }

  if (accepted) {
    const rec = accepted.record;
    const diffs = differences(ref, accepted);
    if (doi && !diffs.some((d) => d.field === 'doi') && (doiUnregistered || (doiRecord && doiRecord !== accepted && doiRecord.record.doi !== rec.doi))) {
      diffs.unshift({
        field: 'doi',
        cited: doi,
        actual: rec.doi ?? '(none on record)',
        severity: 'major',
        note: doiUnregistered ? 'The cited DOI is not registered.' : `The cited DOI belongs to a different work: "${cleanField(doiRecord!.record.title, 200)}".`,
      });
    }
    let retraction: RetractionResult | undefined;
    if (rec.doi) {
      retraction = await checkRetraction(deps, rec.doi, rec.retractionSignals);
      for (const s of retraction.sources_checked) {
        if (s.status === 'error') L.statuses.push({ ...s, detail: `Retraction check: ${s.detail}` });
      }
    }
    const notices = retraction?.notices ?? rec.retractionSignals;
    const retracted =
      retraction?.verdict === 'RETRACTED' || (!retraction && rec.retractionSignals.some((n) => n.type === 'retraction' || n.type === 'withdrawal'));
    const major = diffs.filter((d) => d.severity === 'major');
    let corrected: string | undefined;
    const bookMismatch = !ref.journal && BOOK_CUE.test(ref.raw) && rec.type !== 'book';
    try {
      corrected = bookMismatch ? undefined : formatCitation(rec, style);
    } catch (err) {
      corrected = undefined;
      L.statuses.push({ name: rec.source, status: 'error', detail: `Could not format a corrected citation: ${describeError(err)}` });
    }
    const where = `${SOURCE_LABEL[rec.source]} record ${rec.recordUrl}`;
    let verdict: Verdict;
    let reason: string;
    if (retracted) {
      verdict = 'RETRACTED';
      reason = `${retraction?.reason ?? 'The record is marked as retracted.'} Matched ${where}.`;
    } else if (major.length > 0) {
      verdict = 'MISMATCH';
      reason = `The work exists (${where}) but the citation has wrong details: ${major.map((d) => d.field).join(', ')}.`;
    } else {
      verdict = 'VERIFIED';
      reason = `Matches ${where}${diffs.length ? `; minor differences: ${diffs.map((d) => d.field).join(', ')}` : ''}.`;
      if (bookMismatch) reason += ` The citation is to a book but the database record is a ${rec.type} listing, so no corrected citation is generated; check the edition and publisher by hand.`;
    }
    if (retraction?.verdict === 'UNCHECKABLE' && !retracted) reason += ' Retraction status could not be confirmed.';
    return {
      verdict,
      confidence: confidence(accepted, diffs),
      reason,
      matched: toMatched(rec),
      differences: diffs,
      retraction: retraction ? { status: retraction.status, reason: retraction.reason, notices } : undefined,
      corrected_citation: corrected,
      sources_checked: L.statuses,
    };
  }

  // No accepted match.
  const closest = L.pool
    .filter((s) => s.titleSim >= T.closestCandidate)
    .sort((a, b) => b.score - a.score)[0];
  const closestOut = closest ? { ...toMatched(closest.record), title_similarity: Math.round(closest.titleSim * 100) / 100 } : undefined;
  if (L.anyError) {
    const failed = L.statuses.filter((s) => s.status === 'error');
    return {
      verdict: 'UNCHECKABLE',
      confidence: 0,
      reason: `Could not complete the check: ${failed.map((f) => `${SOURCE_LABEL[f.name] ?? f.name}: ${(f.detail ?? 'error').replace(/\.$/, '')}`).join('; ')}. The sources that answered had no matching record.`,
      differences: [],
      closest_candidate: closestOut,
      sources_checked: L.statuses,
    };
  }
  const parts = ['Could not verify: no record in Crossref, OpenAlex or PubMed matches this citation.'];
  if (doiRecord) parts.push(`The cited DOI belongs to a different work: "${cleanField(doiRecord.record.title, 200)}" (${doiRecord.record.recordUrl}).`);
  else if (doiUnregistered) parts.push(`The cited DOI ${doi} is not registered in Crossref or OpenAlex.`);
  if (closestOut) parts.push('The closest record is shown for comparison only; it is not a match.');
  if (NON_INDEXED_HINT.test(ref.raw) || (ref.title === undefined && !doi)) {
    parts.push('Books, reports, web pages, legal sources and news articles are often not indexed in these databases; check this one by hand.');
  }
  return {
    verdict: 'NOT_FOUND',
    confidence: Math.round((1 - (closest?.score ?? 0)) * 100) / 100,
    reason: parts.join(' '),
    differences: [],
    closest_candidate: closestOut,
    sources_checked: L.statuses,
  };
}

export interface ListResult {
  summary: Record<Verdict, number> & { checked: number };
  results: Array<VerifyResult & { index: number }>;
}

export async function verifyReferenceList(
  deps: Deps,
  refs: CitedReference[],
  style: CitationStyle = 'apa',
  opts: { concurrency?: number; itemTimeoutMs?: number } = {},
): Promise<ListResult> {
  const concurrency = opts.concurrency ?? 4;
  const itemTimeoutMs = opts.itemTimeoutMs ?? deps.config.toolTimeoutMs;
  const shared = new Map<string, Promise<VerifyResult>>();
  const results: Array<VerifyResult & { index: number }> = new Array(refs.length);

  const runOne = (ref: CitedReference): Promise<VerifyResult> => {
    const key = JSON.stringify(ref);
    let p = shared.get(key);
    if (!p) {
      p = withTimeout(verifyReference(deps, ref, style), itemTimeoutMs).catch((err): VerifyResult => ({
        verdict: 'UNCHECKABLE',
        confidence: 0,
        reason: `The check failed: ${describeError(err)}`,
        differences: [],
        sources_checked: [],
      }));
      shared.set(key, p);
    }
    return p;
  };

  let next = 0;
  const worker = async () => {
    while (next < refs.length) {
      const i = next++;
      results[i] = { index: i, ...(await runOne(refs[i]!)) };
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, refs.length) }, worker));

  const summary = { checked: refs.length, VERIFIED: 0, MISMATCH: 0, NOT_FOUND: 0, RETRACTED: 0, DEAD_LINK: 0, UNCHECKABLE: 0 };
  for (const r of results) summary[r.verdict]++;
  return { summary, results };
}

export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  return Promise.race([
    p.finally(() => clearTimeout(timer)),
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Timed out after ${Math.round(ms / 1000)} s; the databases may be slow. Try again later.`)), ms);
    }),
  ]);
}
