import { cleanRecord } from './clean.js';
import type { Deps } from '../deps.js';
import { TTL } from '../deps.js';
import { NetError } from '../net/errors.js';
import { contentTokens, normalizeDoi, stripMarkup } from '../match/normalize.js';
import type { CitedReference } from '../match/score.js';
import type { Person, WorkRecord } from './types.js';

const BASE = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils';

interface PmSummary {
  uid?: string;
  title?: string;
  authors?: Array<{ name?: string; authtype?: string }>;
  pubdate?: string;
  epubdate?: string;
  fulljournalname?: string;
  source?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  pubtype?: string[];
  articleids?: Array<{ idtype?: string; value?: string }>;
}

/** "Wakefield AJ" -> family "Wakefield", given "AJ". */
function vancouver(name: string): Person {
  const parts = name.trim().split(/\s+/);
  const last = parts[parts.length - 1] ?? '';
  if (parts.length >= 2 && /^[A-Z]{1,4}$/.test(last)) return { family: parts.slice(0, -1).join(' '), given: last };
  return { family: name.trim() };
}

function year(s: string | undefined): number | undefined {
  const m = s?.match(/\b(1[6-9]\d\d|20\d\d)\b/);
  return m ? Number(m[1]) : undefined;
}

function mapPubmedRaw(s: PmSummary): WorkRecord | undefined {
  const pmid = s.uid;
  const title = stripMarkup(s.title ?? '').replace(/\.\s*$/, '').replace(/\s+/g, ' ').trim();
  if (!pmid || !title) return undefined;
  const ids = s.articleids ?? [];
  const doi = normalizeDoi(ids.find((i) => i.idtype === 'doi')?.value);
  const pmc = ids.find((i) => i.idtype === 'pmc')?.value;
  const years = [year(s.pubdate), year(s.epubdate)].filter((y): y is number => y !== undefined);
  const pubtype = s.pubtype ?? [];
  return {
    source: 'pubmed',
    id: pmid,
    recordUrl: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
    doi,
    title,
    altTitles: [],
    authors: (s.authors ?? []).filter((a) => (a.authtype ?? 'Author') === 'Author' && a.name).map((a) => vancouver(a.name!)),
    year: years.length ? Math.min(...years) : undefined,
    years,
    journal: s.fulljournalname || s.source,
    journalAlt: s.source ? [s.source] : [],
    volume: s.volume || undefined,
    issue: s.issue || undefined,
    pages: s.pages || undefined,
    type: 'article-journal',
    pmid,
    pmcid: pmc,
    retractionSignals: pubtype.includes('Retracted Publication')
      ? [{ type: 'retraction', source: 'pubmed', label: 'PubMed publication type: Retracted Publication' }]
      : [],
  };
}

function params(deps: Deps, url: URL): string {
  url.searchParams.set('retmode', 'json');
  url.searchParams.set('tool', 'sourcecheck');
  url.searchParams.set('email', deps.config.contactEmail);
  return url.toString();
}

export function pubmedTerm(ref: CitedReference): string {
  if (ref.title) {
    const words = contentTokens(ref.title).filter((t) => t.length >= 3).slice(0, 10);
    if (words.length >= 2) return words.map((w) => `${w}[ti]`).join(' AND ');
  }
  return ref.raw.replace(/https?:\/\/\S+/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
}

export async function pubmedSummaries(deps: Deps, ids: string[]): Promise<WorkRecord[]> {
  if (ids.length === 0) return [];
  const url = new URL(`${BASE}/esummary.fcgi`);
  url.searchParams.set('db', 'pubmed');
  url.searchParams.set('id', ids.join(','));
  const res = await deps.http.get(params(deps, url), { limitKey: 'pubmed', cacheTtlMs: TTL.metadata });
  if (res.status !== 200) throw new NetError('http', `PubMed returned HTTP ${res.status}.`, res.status);
  const body = res.json<{ result?: Record<string, unknown> & { uids?: string[] }; error?: string }>();
  if (!body.result) throw new NetError('http', `PubMed returned an unexpected response${body.error ? `: ${body.error}` : ''}.`);
  return (body.result.uids ?? [])
    .map((u) => mapPubmed(body.result![u] as PmSummary))
    .filter((r): r is WorkRecord => !!r);
}

export async function pubmedSearch(deps: Deps, ref: CitedReference): Promise<WorkRecord[]> {
  const url = new URL(`${BASE}/esearch.fcgi`);
  url.searchParams.set('db', 'pubmed');
  const t = pubmedTerm(ref);
  if (!t) return [];
  url.searchParams.set('term', t);
  url.searchParams.set('retmax', '5');
  const res = await deps.http.get(params(deps, url), { limitKey: 'pubmed', cacheTtlMs: TTL.metadata });
  if (res.status !== 200) throw new NetError('http', `PubMed returned HTTP ${res.status}.`, res.status);
  const body = res.json<{ esearchresult?: { idlist?: string[]; ERROR?: string } }>();
  if (!body.esearchresult) throw new NetError('http', 'PubMed returned an unexpected response.');
  if (body.esearchresult.ERROR) throw new NetError('http', `PubMed search error: ${body.esearchresult.ERROR}`);
  return pubmedSummaries(deps, body.esearchresult.idlist ?? []);
}

export function mapPubmed(s: PmSummary): WorkRecord | undefined {
  const r = mapPubmedRaw(s);
  return r ? cleanRecord(r) : undefined;
}
