import { distance } from 'fastest-levenshtein';
import { foldDiacritics } from './normalize.js';

interface Tok {
  t: string;
  start: number;
  end: number;
}

/** Word tokens with their character offsets in the original text. */
export function wordTokens(text: string): Tok[] {
  const folded = foldDiacritics(text).toLowerCase().replace(/['’‘`´]/g, '\u0000');
  const out: Tok[] = [];
  const re = /[\p{L}\p{N}\u0000]+/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(folded)) !== null) {
    const t = m[0].replace(/\u0000/g, '');
    if (t) out.push({ t, start: m.index, end: m.index + m[0].length });
  }
  return out;
}

/** Splits a quotation at ellipses and editorial insertions ("[...]", "[the]") into segments. */
export function quoteSegments(quote: string): string[][] {
  return quote
    .split(/\s*(?:\.\s?\.\s?\.|…|\[[^\]]*\])\s*/)
    .map((seg) => wordTokens(seg).map((x) => x.t))
    .filter((seg) => seg.length > 0);
}

function indexOfSeq(hay: string[], needle: string[], from: number): number {
  outer: for (let i = from; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}

function ratio(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  return max === 0 ? 1 : 1 - distance(a, b) / max;
}

export interface QuoteMatch {
  match: 'exact' | 'approximate' | 'absent';
  similarity: number;
  /** The passage in the source closest to the quote (original text). */
  passage?: string;
}

export const QUOTE_APPROX_THRESHOLD = 0.85;
export const QUOTE_SHOW_CLOSEST = 0.5;

/**
 * Looks for a quotation in source text. Punctuation, case, curly quotes and diacritics are ignored;
 * words must match. Ellipses allow omitted text between segments.
 */
export function findQuoteInText(quote: string, source: string): QuoteMatch {
  const segs = quoteSegments(quote);
  const src = wordTokens(source);
  const words = src.map((x) => x.t);
  const qWords = segs.flat();
  if (qWords.length === 0 || words.length === 0) return { match: 'absent', similarity: 0 };

  // Exact: every segment appears, in order.
  let pos = 0;
  let firstStart = -1;
  let lastEnd = -1;
  let exact = true;
  for (const seg of segs) {
    const at = indexOfSeq(words, seg, pos);
    if (at < 0) {
      exact = false;
      break;
    }
    if (firstStart < 0) firstStart = at;
    lastEnd = at + seg.length - 1;
    pos = at + seg.length;
  }
  if (exact) {
    return { match: 'exact', similarity: 1, passage: source.slice(src[firstStart]!.start, src[lastEnd]!.end) };
  }

  // Approximate: vote for alignments where quote words appear, then score the best windows.
  const qIndex = new Map<string, number[]>();
  qWords.forEach((w, i) => qIndex.set(w, [...(qIndex.get(w) ?? []), i]));
  const votes = new Map<number, number>();
  words.forEach((w, p) => {
    for (const i of qIndex.get(w) ?? []) {
      const start = p - i;
      if (start >= -2 && start < words.length) votes.set(start, (votes.get(start) ?? 0) + 1);
    }
  });
  const starts = [...votes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([s]) => Math.max(0, s));
  const qStr = qWords.join(' ');
  let best = { sim: 0, start: 0, end: 0 };
  for (const s of starts) {
    for (let len = Math.max(1, qWords.length - 3); len <= qWords.length + 3; len++) {
      if (s + len > words.length) break;
      const sim = ratio(qStr, words.slice(s, s + len).join(' '));
      if (sim > best.sim) best = { sim, start: s, end: s + len - 1 };
    }
  }
  const sim = Math.round(best.sim * 100) / 100;
  const passage = best.sim > 0 ? source.slice(src[best.start]!.start, src[best.end]!.end) : undefined;
  if (best.sim >= QUOTE_APPROX_THRESHOLD) return { match: 'approximate', similarity: sim, passage };
  return { match: 'absent', similarity: sim, passage: best.sim >= QUOTE_SHOW_CLOSEST ? passage : undefined };
}
