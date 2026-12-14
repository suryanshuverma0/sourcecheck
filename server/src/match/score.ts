import type { WorkRecord } from '../sources/types.js';
import { contentTokens, foldDiacritics, normalizeDoi, surnameKeys } from './normalize.js';
import {
  compareAuthors,
  journalSimilarity,
  titleInRawSimilarity,
  titleSimilarity,
  type AuthorComparison,
} from './similarity.js';

/** A reference as the user's document gives it. Claude fills the parsed fields it can. */
export interface CitedReference {
  raw: string;
  title?: string;
  authors?: string[];
  year?: number;
  journal?: string;
  doi?: string;
  volume?: string;
  issue?: string;
  pages?: string;
}

export type Severity = 'major' | 'minor';
export interface Difference {
  field: 'title' | 'authors' | 'year' | 'journal' | 'doi' | 'volume' | 'issue' | 'pages';
  cited: string;
  actual: string;
  severity: Severity;
  note?: string;
}

/** Thresholds, tuned on eval/references.jsonl. Changing them requires re-running the evaluation. */
export const T = {
  /** Title similarity accepted on its own (unless authors and year both contradict). */
  titleStrong: 0.92,
  /** Title similarity accepted when authors or year support it. */
  titleSupported: 0.8,
  /** Minimum title similarity for a record reached by the cited DOI. */
  titleViaDoi: 0.75,
  /** Below this, a DOI-resolved record is a different work. */
  titleDifferentWork: 0.5,
  /** Title wording differences below this are a major difference. */
  titleMajor: 0.85,
  /** Title wording differences below this (and above titleMajor) are listed as minor. */
  titleMinor: 0.95,
  authorSupport: 0.5,
  journalMajor: 0.5,
  journalMinor: 0.8,
  /** Lowest title similarity for a "closest candidate" shown alongside NOT_FOUND. */
  closestCandidate: 0.5,
} as const;

export interface Scored {
  record: WorkRecord;
  titleSim: number;
  authors: AuthorComparison;
  yearDelta: number | null;
  journalSim: number | null;
  doiMatch: boolean | null;
  accepted: boolean;
  score: number;
}

function yearDelta(cited: number | undefined, rec: WorkRecord): number | null {
  if (!cited || rec.years.length === 0) return null;
  return Math.min(...rec.years.map((y) => Math.abs(y - cited)));
}

export function citedTitleOf(ref: CitedReference): string | undefined {
  return ref.title?.trim() || undefined;
}

export function scoreCandidate(ref: CitedReference, rec: WorkRecord, viaDoi = false): Scored {
  const citedTitle = citedTitleOf(ref);
  const titles = [rec.title, ...rec.altTitles].filter(Boolean);
  const titleSim = citedTitle
    ? titleSimilarity(citedTitle, titles)
    : Math.max(0, ...titles.map((t) => titleInRawSimilarity(ref.raw, t)));
  const authors = compareAuthors(ref.authors ?? [], rec.authors);
  const yd = yearDelta(ref.year, rec);
  const journalSim = ref.journal ? journalSimilarity(ref.journal, [rec.journal ?? '', ...rec.journalAlt].filter(Boolean)) : null;
  const citedDoi = normalizeDoi(ref.doi);
  const doiMatch = citedDoi && rec.doi ? citedDoi === rec.doi : null;

  const yearOK = yd !== null && yd <= 1;
  const authorSupport = authors.overlap !== null && authors.overlap >= T.authorSupport;
  // When only the raw citation was given, look for the record's surnames and year in it.
  const rawSupport = !ref.authors?.length && ref.year === undefined && rawSupports(ref.raw, rec);
  const support = authorSupport || yearOK || rawSupport;
  const authorsContradict = authors.overlap === 0;
  const yearContradicts = yd !== null && yd > 1;
  const shortTitle = contentTokens(citedTitle ?? rec.title).length <= 3;

  let accepted: boolean;
  // Raw text with the DOI and links removed: if nothing is left, the DOI is the whole citation.
  const rawRest = contentTokens(ref.raw.replace(/https?:\/\/\S+/g, ' ').replace(/\b(doi:?\s*)?10\.\d{4,9}\/\S+/gi, ' ')).length;
  if (viaDoi && !citedTitle && rawRest < 3 && !ref.authors?.length && !ref.year) {
    accepted = true;
  } else if (viaDoi) {
    // The DOI points here; a garbled title is still this work if authors or year agree.
    accepted = titleSim >= T.titleViaDoi || (titleSim >= T.titleDifferentWork && (authorSupport || yearOK));
  } else if (titleSim >= T.titleStrong) {
    accepted = !(authorsContradict && yearContradicts) && (!shortTitle || support);
  } else if (titleSim >= T.titleSupported) {
    accepted = support && !authorsContradict;
  } else {
    accepted = false;
  }

  const yearScore = yd === null ? 0.5 : yd === 0 ? 1 : yd === 1 ? 0.8 : 0;
  const authorScore = authors.overlap ?? 0.5;
  const journalScore = journalSim ?? 0.5;
  let score = 0.5 * titleSim + 0.2 * authorScore + 0.15 * yearScore + 0.15 * journalScore;
  if (doiMatch && titleSim >= T.titleStrong) score = Math.max(score, 0.99);
  return { record: rec, titleSim, authors, yearDelta: yd, journalSim, doiMatch, accepted, score: round(score) };
}

/** True when the raw citation text names one of the record's first three authors and a year within one of it. */
export function rawSupports(raw: string, rec: WorkRecord): boolean {
  const words = new Set(foldDiacritics(raw.toLowerCase()).match(/[a-z]+/g) ?? []);
  const surname = rec.authors.slice(0, 3).some((p) => surnameKeys(`${p.family},`).some((k) => k.length > 1 && words.has(k)));
  const years = (raw.match(/\b(1[5-9]\d\d|20\d\d)\b/g) ?? []).map(Number);
  const year = years.some((y) => rec.years.some((ry) => Math.abs(ry - y) <= 1));
  return surname && year;
}

export function round(n: number): number {
  return Math.round(n * 100) / 100;
}

function digits(s: string | undefined): string {
  return (s ?? '').replace(/[^0-9a-z]/gi, '').toLowerCase();
}

function firstPage(p: string | undefined): string {
  return (p ?? '').split(/[-–—]/)[0]!.replace(/[^0-9a-z]/gi, '').toLowerCase();
}

function names(rec: WorkRecord, n = 6): string {
  const list = rec.authors.slice(0, n).map((a) => a.family);
  return list.join(', ') + (rec.authors.length > n ? ', et al.' : '');
}

/** Field-level differences between the citation and the matched record. */
export function differences(ref: CitedReference, s: Scored): Difference[] {
  const out: Difference[] = [];
  const rec = s.record;
  const citedTitle = citedTitleOf(ref);
  if (citedTitle && s.titleSim < T.titleMinor) {
    out.push({ field: 'title', cited: citedTitle, actual: rec.title, severity: s.titleSim < T.titleMajor ? 'major' : 'minor' });
  }
  if (s.authors.overlap !== null) {
    if (s.authors.firstAuthorFound === false || s.authors.overlap < T.authorSupport) {
      out.push({
        field: 'authors',
        cited: (ref.authors ?? []).join(', '),
        actual: names(rec),
        severity: 'major',
        note: s.authors.firstAuthorFound === false ? 'First author does not match.' : 'Most cited authors are not on the record.',
      });
    } else if (s.authors.missing.length > 0) {
      out.push({
        field: 'authors',
        cited: (ref.authors ?? []).join(', '),
        actual: names(rec),
        severity: 'minor',
        note: `Not on the record: ${s.authors.missing.join(', ')}.`,
      });
    }
  }
  if (s.yearDelta !== null && s.yearDelta > 0 && rec.year !== undefined) {
    out.push({
      field: 'year',
      cited: String(ref.year),
      actual: rec.years.length > 1 ? `${rec.year} (dates on record: ${[...new Set(rec.years)].join(', ')})` : String(rec.year),
      severity: s.yearDelta > 1 ? 'major' : 'minor',
      note: s.yearDelta === 1 ? 'Off by one year; often online-first versus print date.' : undefined,
    });
  }
  if (ref.journal && s.journalSim !== null && rec.journal && s.journalSim < T.journalMinor) {
    const journalArticle = rec.type === 'article-journal';
    out.push({
      field: 'journal',
      cited: ref.journal,
      actual: rec.journal,
      severity: s.journalSim < T.journalMajor && journalArticle ? 'major' : 'minor',
    });
  }
  const citedDoi = normalizeDoi(ref.doi);
  if (citedDoi && rec.doi && citedDoi !== rec.doi) {
    out.push({ field: 'doi', cited: citedDoi, actual: rec.doi, severity: 'major' });
  }
  if (ref.volume && rec.volume && digits(ref.volume) !== digits(rec.volume)) {
    out.push({ field: 'volume', cited: ref.volume, actual: rec.volume, severity: 'minor' });
  }
  if (ref.issue && rec.issue && digits(ref.issue) !== digits(rec.issue)) {
    out.push({ field: 'issue', cited: ref.issue, actual: rec.issue, severity: 'minor' });
  }
  if (ref.pages && rec.pages && firstPage(ref.pages) !== firstPage(rec.pages)) {
    out.push({ field: 'pages', cited: ref.pages, actual: rec.pages, severity: 'minor' });
  }
  return out;
}

/**
 * Confidence that the matched record is the cited work, 0–1. It measures identity (title, authors,
 * DOI), not whether the details agree: a MISMATCH on an exact title and author match is confident.
 */
export function confidence(s: Scored, _diffs: Difference[]): number {
  const authorScore = s.authors.overlap ?? 0.5;
  let c = 0.65 * s.titleSim + 0.35 * authorScore;
  if (s.doiMatch && s.titleSim >= T.titleStrong) c = Math.max(c, 0.99);
  // A bare DOI that resolves: the work exists, but nothing else was cited to compare.
  if (s.doiMatch && s.titleSim < T.titleViaDoi) c = Math.max(c, 0.9);
  return round(Math.min(1, c));
}
