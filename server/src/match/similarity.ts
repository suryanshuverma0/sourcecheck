import { distance } from 'fastest-levenshtein';
import { contentTokens, foldDiacritics, normalizeTitle, stripMarkup, surnameKeys } from './normalize.js';

/** 1 - normalized Levenshtein distance, on already-normalized strings. */
export function levRatio(a: string, b: string): number {
  if (a === b) return 1;
  const max = Math.max(a.length, b.length);
  if (max === 0) return 1;
  return 1 - distance(a, b) / max;
}

/** Sørensen–Dice overlap of word multisets. Robust to word order, strict about missing/extra words. */
export function diceTokens(a: string[], b: string[]): number {
  if (a.length === 0 && b.length === 0) return 1;
  if (a.length === 0 || b.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const t of a) counts.set(t, (counts.get(t) ?? 0) + 1);
  let inter = 0;
  for (const t of b) {
    const c = counts.get(t) ?? 0;
    if (c > 0) {
      inter++;
      counts.set(t, c - 1);
    }
  }
  return (2 * inter) / (a.length + b.length);
}

function mainTitle(t: string): string {
  // The part before a subtitle separator.
  const m = stripMarkup(t).split(/\s*[:?!]\s+|\s+[–—-]\s+|\.\s+/)[0];
  return m ?? t;
}

/**
 * Similarity of a cited title to a record title, 0–1.
 * Takes the best of character-level and word-level similarity across title variants, and allows
 * a cited title that omits the record's subtitle (or vice versa) with a small penalty.
 */
export function titleSimilarity(cited: string, candidates: string[]): number {
  const c = normalizeTitle(cited);
  if (!c) return 0;
  const cTok = contentTokens(cited);
  let best = 0;
  for (const cand of candidates) {
    const n = normalizeTitle(cand);
    if (!n) continue;
    const full = Math.max(levRatio(c, n), diceTokens(cTok, contentTokens(cand)));
    best = Math.max(best, full);
    // Subtitle present on only one side.
    const cm = normalizeTitle(mainTitle(cited));
    const nm = normalizeTitle(mainTitle(cand));
    if (nm && nm !== n && nm.split(' ').length >= 3) best = Math.max(best, levRatio(c, nm) * 0.97);
    if (cm && cm !== c && cm.split(' ').length >= 3) best = Math.max(best, levRatio(cm, n) * 0.97);
  }
  return best;
}

/**
 * Similarity of a record title to a raw citation string when no separate title was given:
 * the best-matching window of the raw text.
 */
export function titleInRawSimilarity(raw: string, candTitle: string): number {
  const r = normalizeTitle(raw);
  const t = normalizeTitle(candTitle);
  if (!r || !t) return 0;
  if (r.includes(t)) return 1;
  const rw = r.split(' ');
  const tw = t.split(' ');
  let best = 0;
  for (const len of [tw.length - 1, tw.length, tw.length + 1]) {
    if (len < 1) continue;
    for (let i = 0; i + len <= rw.length; i++) {
      const win = rw.slice(i, i + len).join(' ');
      best = Math.max(best, levRatio(win, t));
    }
  }
  return best;
}

function surnameMatch(a: string[], b: string[]): boolean {
  for (const x of a) {
    for (const y of b) {
      if (x === y) return true;
      if (x.length >= 5 && y.length >= 5 && levRatio(x, y) >= 0.85) return true;
    }
  }
  return false;
}

export interface AuthorComparison {
  /** Share of cited authors (first five) found among the record's authors. null when none cited. */
  overlap: number | null;
  firstAuthorFound: boolean | null;
  /** Cited surnames missing from the record. */
  missing: string[];
}

export function compareAuthors(cited: string[], record: Array<{ family: string; given?: string }>): AuthorComparison {
  const citedKeys = cited
    .filter((n) => !/^\s*(et\.?\s*al\.?|others|and others)\s*$/i.test(n))
    .slice(0, 5)
    .map((n) => ({ name: n, keys: surnameKeys(n) }))
    .filter((x) => x.keys.length > 0);
  if (citedKeys.length === 0 || record.length === 0) return { overlap: null, firstAuthorFound: null, missing: [] };
  const recKeys = record.map((p) => surnameKeys(`${p.family},`));
  let found = 0;
  const missing: string[] = [];
  citedKeys.forEach((c) => {
    if (recKeys.some((rk) => surnameMatch(c.keys, rk))) found++;
    else missing.push(c.name);
  });
  const first = citedKeys[0]!;
  const firstAuthorFound = recKeys.slice(0, 3).some((rk) => surnameMatch(first.keys, rk));
  return { overlap: found / citedKeys.length, firstAuthorFound, missing };
}

const JOURNAL_STOP = new Set(['of', 'the', 'and', 'for', 'in', 'on', 'a', 'an', 'de', 'la', 'und', 'fur', 'der']);

function journalTokens(s: string): string[] {
  return foldDiacritics(stripMarkup(s))
    .toLowerCase()
    .replace(/&/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter((t) => t && !JOURNAL_STOP.has(t));
}

/** True when `abbr` could be an abbreviation of `word` (same first letter, letters in order). */
function abbreviates(abbr: string, word: string): boolean {
  if (abbr === word) return true;
  if (abbr[0] !== word[0] || abbr.length > word.length) return false;
  let i = 0;
  for (const ch of word) if (ch === abbr[i]) i++;
  return i === abbr.length;
}

/** Fraction of cited journal tokens that abbreviate the record's journal tokens in order. */
function abbreviationScore(cited: string[], full: string[]): number {
  if (cited.length === 0 || full.length === 0) return 0;
  let j = 0;
  let matched = 0;
  for (const c of cited) {
    let k = j;
    while (k < full.length && !abbreviates(c, full[k]!)) k++;
    if (k < full.length) {
      matched++;
      j = k + 1;
    }
  }
  return matched / cited.length;
}

/** Similarity of a cited venue to a record's venue names, 0–1. Abbreviation-aware (e.g. "J Am Chem Soc"). */
export function journalSimilarity(cited: string, candidates: string[]): number {
  const c = journalTokens(cited);
  if (c.length === 0) return 0;
  let best = 0;
  for (const cand of candidates) {
    const f = journalTokens(cand);
    if (f.length === 0) continue;
    best = Math.max(best, levRatio(c.join(' '), f.join(' ')), diceTokens(c, f));
    const ab = abbreviationScore(c, f);
    // Every cited word abbreviates a record word, in order. Full credit only if no record word is left over.
    if (ab === 1) best = Math.max(best, c.length >= f.length ? 1 : 0.75);
  }
  return best;
}
