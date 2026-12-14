import { cleanRecord } from './clean.js';
import type { Deps } from '../deps.js';
import { TTL } from '../deps.js';
import { NetError } from '../net/errors.js';
import { normalizeDoi, stripMarkup, surnameKey } from '../match/normalize.js';
import type { CitedReference } from '../match/score.js';
import type { NoticeType, Person, RetractionNotice, WorkRecord } from './types.js';

const BASE = 'https://api.crossref.org';
const SELECT = [
  'DOI', 'title', 'subtitle', 'original-title', 'short-title', 'author', 'editor', 'issued', 'published-print',
  'published-online', 'published', 'container-title', 'short-container-title', 'volume', 'issue', 'page', 'type',
  'updated-by', 'update-to', 'publisher', 'is-referenced-by-count',
].join(',');

interface CrDate {
  'date-parts'?: Array<Array<number | null>>;
}
interface CrUpdate {
  DOI?: string;
  type?: string;
  label?: string;
  source?: string;
  updated?: CrDate & { 'date-time'?: string };
}
export interface CrWork {
  DOI?: string;
  title?: string[];
  subtitle?: string[];
  'original-title'?: string[];
  'short-title'?: string[];
  author?: Array<{ family?: string; given?: string; name?: string }>;
  editor?: Array<{ family?: string; given?: string; name?: string }>;
  issued?: CrDate;
  'published-print'?: CrDate;
  'published-online'?: CrDate;
  published?: CrDate;
  'container-title'?: string[];
  'short-container-title'?: string[];
  volume?: string;
  issue?: string;
  page?: string;
  type?: string;
  publisher?: string;
  'is-referenced-by-count'?: number;
  'updated-by'?: CrUpdate[];
  'update-to'?: CrUpdate[];
}

const TYPE_MAP: Record<string, string> = {
  'journal-article': 'article-journal',
  'book-chapter': 'chapter',
  'book-section': 'chapter',
  'book-part': 'chapter',
  'proceedings-article': 'paper-conference',
  'posted-content': 'article',
  book: 'book',
  monograph: 'book',
  'edited-book': 'book',
  'reference-book': 'book',
  report: 'report',
  'report-component': 'report',
  dissertation: 'thesis',
  dataset: 'dataset',
  'reference-entry': 'entry',
  standard: 'standard',
};

function yearOf(d: CrDate | undefined): number | undefined {
  const y = d?.['date-parts']?.[0]?.[0];
  return typeof y === 'number' && y > 1000 ? y : undefined;
}

export function noticeType(t: string | undefined): NoticeType {
  const n = (t ?? '').toLowerCase().replace(/[\s-]+/g, '_');
  if (n === 'retraction' || n === 'retracted') return 'retraction';
  if (n === 'withdrawal' || n === 'withdrawn' || n === 'removal') return 'withdrawal';
  if (n === 'expression_of_concern' || n === 'concern') return 'expression_of_concern';
  if (n === 'correction' || n === 'erratum' || n === 'corrigendum' || n === 'partial_retraction' || n === 'addendum') {
    return n === 'partial_retraction' ? 'retraction' : 'correction';
  }
  return 'other';
}

function dateOf(u: CrUpdate): string | undefined {
  if (u.updated?.['date-time']) return u.updated['date-time'].slice(0, 10);
  const p = u.updated?.['date-parts']?.[0];
  return p ? p.filter((x) => x !== null).join('-') : undefined;
}

function person(a: { family?: string; given?: string; name?: string }): Person | undefined {
  if (a.family) return { family: stripMarkup(a.family).trim(), given: a.given ? stripMarkup(a.given).trim() : undefined };
  if (a.name) return { family: stripMarkup(a.name).trim() };
  return undefined;
}

function mapCrossrefRaw(w: CrWork): WorkRecord | undefined {
  const doi = normalizeDoi(w.DOI);
  const title = stripMarkup(w.title?.[0] ?? '').replace(/\s+/g, ' ').trim();
  if (!doi || !title) return undefined;
  const sub = w.subtitle?.[0] ? stripMarkup(w.subtitle[0]).trim() : undefined;
  const altTitles = [
    ...(sub ? [`${title}: ${sub}`] : []),
    ...(w['original-title'] ?? []).map(stripMarkup),
    ...(w['short-title'] ?? []).map(stripMarkup),
    ...(w.title ?? []).slice(1).map(stripMarkup),
  ];
  const years = [yearOf(w.issued), yearOf(w['published-print']), yearOf(w['published-online']), yearOf(w.published)].filter(
    (y): y is number => y !== undefined,
  );
  const signals: RetractionNotice[] = (w['updated-by'] ?? []).map((u) => ({
    type: noticeType(u.type),
    noticeDoi: normalizeDoi(u.DOI),
    date: dateOf(u),
    source: u.source === 'retraction-watch' ? 'retraction-watch' : 'publisher',
    label: u.label,
  }));
  if (/^\s*(retracted|withdrawn)\b/i.test(title) && !signals.some((s) => s.type === 'retraction' || s.type === 'withdrawal')) {
    signals.push({ type: /^\s*withdrawn/i.test(title) ? 'withdrawal' : 'retraction', source: 'title', label: 'Title marked by publisher' });
  }
  const people = (w.author?.length ? w.author : (w.editor ?? [])).map(person).filter((p): p is Person => !!p);
  const journal = w['container-title']?.[0] ? stripMarkup(w['container-title'][0]) : undefined;
  return {
    source: 'crossref',
    id: doi,
    recordUrl: `https://doi.org/${doi}`,
    doi,
    title,
    altTitles,
    authors: people,
    year: years.length ? Math.min(...years) : undefined,
    years,
    journal,
    journalAlt: [...(w['container-title'] ?? []).slice(1), ...(w['short-container-title'] ?? [])].map(stripMarkup),
    volume: w.volume,
    issue: w.issue,
    pages: w.page,
    type: TYPE_MAP[w.type ?? ''] ?? 'document',
    publisher: w.publisher,
    citedBy: w['is-referenced-by-count'],
    retractionSignals: signals,
  };
}

/** True when this record is itself a retraction/correction notice (it updates another DOI). */
export function isNotice(w: CrWork): boolean {
  return (w['update-to']?.length ?? 0) > 0;
}

function withMailto(deps: Deps, url: URL): string {
  url.searchParams.set('mailto', deps.config.contactEmail);
  return url.toString();
}

export async function crossrefByDoi(deps: Deps, doi: string, ttl: number = TTL.metadata): Promise<{ record?: WorkRecord; raw?: CrWork }> {
  const url = withMailto(deps, new URL(`${BASE}/works/${encodeURIComponent(doi)}`));
  const res = await deps.http.get(url, { limitKey: 'crossref', cacheTtlMs: ttl, headers: { accept: 'application/json' } });
  if (res.status === 404) return {};
  if (res.status !== 200) throw new NetError('http', `Crossref returned HTTP ${res.status} for DOI ${doi}.`, res.status);
  const body = res.json<{ message?: CrWork }>();
  if (!body.message) throw new NetError('http', 'Crossref returned an unexpected response.');
  return { record: mapCrossref(body.message), raw: body.message };
}

function queryText(ref: CitedReference, titleOnly: boolean): string {
  if (titleOnly && ref.title) {
    const first = ref.authors?.[0] ? surnameKey(ref.authors[0]) : undefined;
    return [ref.title, first, ref.year].filter(Boolean).join(' ');
  }
  // The full citation string is what query.bibliographic is designed for. Drop URLs; keep it short.
  const raw = ref.raw.replace(/https?:\/\/\S+/g, ' ').replace(/\s+/g, ' ').trim();
  const withTitle = ref.title && !raw.toLowerCase().includes(ref.title.toLowerCase().slice(0, 30)) ? `${ref.title} ${raw}` : raw;
  return withTitle.slice(0, 600);
}

export async function crossrefSearch(deps: Deps, ref: CitedReference, titleOnly = false): Promise<WorkRecord[]> {
  const url = new URL(`${BASE}/works`);
  url.searchParams.set('query.bibliographic', queryText(ref, titleOnly));
  url.searchParams.set('rows', '5');
  url.searchParams.set('select', SELECT);
  const res = await deps.http.get(withMailto(deps, url), {
    limitKey: 'crossref',
    cacheTtlMs: TTL.metadata,
    headers: { accept: 'application/json' },
  });
  if (res.status !== 200) throw new NetError('http', `Crossref search returned HTTP ${res.status}.`, res.status);
  const body = res.json<{ message?: { items?: CrWork[] } }>();
  if (!body.message) throw new NetError('http', 'Crossref returned an unexpected response.');
  return (body.message.items ?? [])
    .filter((w) => !isNotice(w))
    .map(mapCrossref)
    .filter((r): r is WorkRecord => !!r);
}

export function mapCrossref(w: CrWork): WorkRecord | undefined {
  const r = mapCrossrefRaw(w);
  return r ? cleanRecord(r) : undefined;
}
