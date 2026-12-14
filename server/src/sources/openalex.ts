import { cleanRecord } from './clean.js';
import type { Deps } from '../deps.js';
import { TTL } from '../deps.js';
import { NetError } from '../net/errors.js';
import { normalizeDoi, stripMarkup } from '../match/normalize.js';
import type { CitedReference } from '../match/score.js';
import type { Person, WorkRecord } from './types.js';

const BASE = 'https://api.openalex.org';
const SELECT = [
  'id', 'doi', 'title', 'display_name', 'publication_year', 'publication_date', 'authorships', 'primary_location',
  'type', 'is_retracted', 'open_access', 'best_oa_location', 'ids', 'biblio', 'cited_by_count',
].join(',');

interface OaLocation {
  landing_page_url?: string | null;
  pdf_url?: string | null;
  is_oa?: boolean;
  source?: { display_name?: string | null } | null;
}
export interface OaWork {
  id?: string;
  doi?: string | null;
  title?: string | null;
  display_name?: string | null;
  publication_year?: number | null;
  authorships?: Array<{ author?: { display_name?: string | null }; raw_author_name?: string | null }>;
  primary_location?: OaLocation | null;
  best_oa_location?: OaLocation | null;
  open_access?: { is_oa?: boolean; oa_url?: string | null } | null;
  type?: string | null;
  is_retracted?: boolean;
  cited_by_count?: number;
  ids?: { pmid?: string; pmcid?: string };
  biblio?: { volume?: string | null; issue?: string | null; first_page?: string | null; last_page?: string | null };
}

const TYPE_MAP: Record<string, string> = {
  article: 'article-journal',
  'book-chapter': 'chapter',
  book: 'book',
  preprint: 'article',
  dissertation: 'thesis',
  dataset: 'dataset',
  report: 'report',
  review: 'article-journal',
  letter: 'article-journal',
  editorial: 'article-journal',
  erratum: 'article-journal',
  'reference-entry': 'entry',
  standard: 'standard',
};

const PARTICLES = new Set(['van', 'von', 'de', 'der', 'den', 'del', 'della', 'di', 'da', 'du', 'le', 'la', 'al', 'el', 'dos', 'das', 'ten', 'ter']);

/** Splits "Jan van der Berg" into family "van der Berg" and given "Jan". */
export function splitDisplayName(name: string): Person {
  const parts = stripMarkup(name).trim().split(/\s+/);
  if (parts.length === 1) return { family: parts[0]! };
  let i = parts.length - 1;
  while (i > 1 && PARTICLES.has(parts[i - 1]!.toLowerCase())) i--;
  return { family: parts.slice(i).join(' '), given: parts.slice(0, i).join(' ') };
}

function tail(id: string | undefined): string | undefined {
  return id ? id.replace(/^https?:\/\/[^/]+\//, '') : undefined;
}

function mapOpenAlexRaw(w: OaWork): WorkRecord | undefined {
  const title = stripMarkup(w.title ?? w.display_name ?? '').replace(/\s+/g, ' ').trim();
  const id = tail(w.id);
  if (!title || !id) return undefined;
  const doi = normalizeDoi(w.doi ?? undefined);
  const b = w.biblio ?? {};
  const pages = b.first_page ? (b.last_page && b.last_page !== b.first_page ? `${b.first_page}-${b.last_page}` : b.first_page) : undefined;
  const authors = (w.authorships ?? [])
    .map((a) => a.author?.display_name ?? a.raw_author_name)
    .filter((n): n is string => !!n)
    .map(splitDisplayName);
  const year = w.publication_year ?? undefined;
  return {
    source: 'openalex',
    id,
    recordUrl: `https://openalex.org/${id}`,
    doi,
    title,
    altTitles: [],
    authors,
    year,
    years: year ? [year] : [],
    journal: w.primary_location?.source?.display_name ?? undefined,
    journalAlt: [],
    volume: b.volume ?? undefined,
    issue: b.issue ?? undefined,
    pages,
    type: TYPE_MAP[w.type ?? ''] ?? 'document',
    pmid: tail(w.ids?.pmid),
    pmcid: tail(w.ids?.pmcid),
    citedBy: w.cited_by_count,
    retractionSignals: w.is_retracted ? [{ type: 'retraction', source: 'openalex', label: 'OpenAlex is_retracted' }] : [],
  };
}

function finish(deps: Deps, url: URL): string {
  if (deps.config.openAlexApiKey) url.searchParams.set('api_key', deps.config.openAlexApiKey);
  return url.toString();
}

function check(status: number, body: () => unknown): void {
  if (status === 429) {
    throw new NetError(
      'rate_limited',
      'OpenAlex daily free budget is used up for this network (resets at midnight UTC). Adding a free OpenAlex API key in SourceCheck settings raises it.',
      429,
    );
  }
  if (status !== 200) throw new NetError('http', `OpenAlex returned HTTP ${status}.`, status);
  void body;
}

export async function openAlexByDoi(deps: Deps, doi: string, ttl: number = TTL.metadata): Promise<{ record?: WorkRecord; raw?: OaWork }> {
  const url = new URL(`${BASE}/works/doi:${doi}`);
  url.searchParams.set('select', SELECT);
  const res = await deps.http.get(finish(deps, url), { limitKey: 'openalex', cacheTtlMs: ttl });
  if (res.status === 404) return {};
  check(res.status, () => null);
  const w = res.json<OaWork>();
  return { record: mapOpenAlex(w), raw: w };
}

export async function openAlexSearch(deps: Deps, ref: CitedReference): Promise<WorkRecord[]> {
  const url = new URL(`${BASE}/works`);
  if (ref.title) {
    // Commas, pipes and colons are filter syntax; replace them.
    url.searchParams.set('filter', `title.search:${ref.title.replace(/[,|:!]/g, ' ').replace(/\s+/g, ' ').trim()}`);
  } else {
    url.searchParams.set('search', ref.raw.replace(/https?:\/\/\S+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400));
  }
  url.searchParams.set('per-page', '5');
  url.searchParams.set('include_pulled', 'true');
  url.searchParams.set('select', SELECT);
  const res = await deps.http.get(finish(deps, url), { limitKey: 'openalex', cacheTtlMs: TTL.metadata });
  check(res.status, () => null);
  const body = res.json<{ results?: OaWork[] }>();
  if (!Array.isArray(body.results)) throw new NetError('http', 'OpenAlex returned an unexpected response.');
  return body.results.map(mapOpenAlex).filter((r): r is WorkRecord => !!r);
}

/** Open-access full-text locations known to OpenAlex for a DOI. */
export function openAccessUrls(w: OaWork): string[] {
  const urls = [w.best_oa_location?.pdf_url, w.open_access?.oa_url, w.best_oa_location?.landing_page_url];
  return [...new Set(urls.filter((u): u is string => !!u))];
}

export function mapOpenAlex(w: OaWork): WorkRecord | undefined {
  const r = mapOpenAlexRaw(w);
  return r ? cleanRecord(r) : undefined;
}
