import type { WorkRecord } from '../src/sources/types.js';
import { HttpClient, type FetchLike } from '../src/net/http.js';
import { Limiter } from '../src/net/limiter.js';
import type { Deps } from '../src/deps.js';
import { loadConfig } from '../src/config.js';

export function work(p: Partial<WorkRecord> & { title: string }): WorkRecord {
  return {
    source: 'crossref',
    id: p.doi ?? 'id',
    recordUrl: p.doi ? `https://doi.org/${p.doi}` : 'https://example.org/rec',
    altTitles: [],
    authors: [],
    years: p.year ? [p.year] : [],
    journalAlt: [],
    type: 'article-journal',
    retractionSignals: [],
    ...p,
  };
}

/** A FetchLike that answers from a route table: (url) => {status, body, headers} or throws. */
export type Route = (url: string) => { status?: number; body?: unknown; headers?: Record<string, string> } | Error;

export function stubFetch(route: Route, calls: string[] = []): FetchLike {
  return async (url) => {
    calls.push(url);
    const r = route(url);
    if (r instanceof Error) throw r;
    const body = typeof r.body === 'string' || r.body instanceof Uint8Array ? r.body : JSON.stringify(r.body ?? {});
    const res = new Response(body as BodyInit, { status: r.status ?? 200, headers: { 'content-type': 'application/json', ...r.headers } });
    Object.defineProperty(res, 'url', { value: url });
    return res;
  };
}

export function stubDeps(route: Route, calls: string[] = []): Deps {
  const config = loadConfig({});
  const http = new HttpClient({
    userAgent: 'test',
    fetchImpl: stubFetch(route, calls),
    limiter: new Limiter({}, { rate: 10_000, concurrency: 100 }),
    resolve: async () => ['93.184.216.34'],
    sleep: async () => {},
    maxRetries: 2,
  });
  return { config, http };
}

/** Minimal Crossref work JSON. */
export function crWork(p: {
  doi: string;
  title: string;
  authors?: Array<[string, string]>;
  year?: number;
  journal?: string;
  type?: string;
  updatedBy?: Array<{ type: string; source?: string; DOI?: string }>;
}) {
  return {
    DOI: p.doi,
    title: [p.title],
    author: (p.authors ?? []).map(([family, given]) => ({ family, given })),
    issued: p.year ? { 'date-parts': [[p.year]] } : undefined,
    'container-title': p.journal ? [p.journal] : [],
    type: p.type ?? 'journal-article',
    'updated-by': p.updatedBy,
  };
}
