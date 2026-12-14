import type { Deps } from '../deps.js';
import { TTL } from '../deps.js';
import { NetError } from '../net/errors.js';

/** Europe PMC: find the PMCID of an open-access article by DOI. */
export async function europePmcOpenAccess(deps: Deps, doi: string): Promise<{ pmcid?: string; isOpenAccess: boolean }> {
  const url = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
  url.searchParams.set('query', `DOI:"${doi}"`);
  url.searchParams.set('format', 'json');
  url.searchParams.set('resultType', 'lite');
  url.searchParams.set('pageSize', '1');
  const res = await deps.http.get(url.toString(), { limitKey: 'europepmc', cacheTtlMs: TTL.metadata, timeoutMs: 20_000 });
  if (res.status !== 200) throw new NetError('http', `Europe PMC returned HTTP ${res.status}.`, res.status);
  const body = res.json<{ resultList?: { result?: Array<{ pmcid?: string; isOpenAccess?: string; inEPMC?: string }> } }>();
  const r = body.resultList?.result?.[0];
  return { pmcid: r?.pmcid, isOpenAccess: r?.isOpenAccess === 'Y' && r?.inEPMC === 'Y' };
}

/** Europe PMC full text (JATS XML) of an open-access article. */
export async function europePmcFullText(deps: Deps, pmcid: string): Promise<string | undefined> {
  const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/${encodeURIComponent(pmcid)}/fullTextXML`;
  const res = await deps.http.get(url, { limitKey: 'europepmc', cacheTtlMs: TTL.metadata, maxBytes: 20 * 1024 * 1024, timeoutMs: 25_000 });
  if (res.status === 404) return undefined;
  if (res.status !== 200) throw new NetError('http', `Europe PMC full text returned HTTP ${res.status}.`, res.status);
  return res.text();
}

/** Unpaywall: open-access URLs for a DOI. */
export async function unpaywallUrls(deps: Deps, doi: string): Promise<string[]> {
  const url = new URL(`https://api.unpaywall.org/v2/${encodeURIComponent(doi)}`);
  url.searchParams.set('email', deps.config.contactEmail);
  const res = await deps.http.get(url.toString(), { limitKey: 'unpaywall', cacheTtlMs: TTL.metadata });
  if (res.status === 404) return [];
  if (res.status !== 200) throw new NetError('http', `Unpaywall returned HTTP ${res.status}.`, res.status);
  const body = res.json<{
    best_oa_location?: { url_for_pdf?: string | null; url?: string | null } | null;
    oa_locations?: Array<{ url_for_pdf?: string | null; url?: string | null }>;
  }>();
  const locs = [body.best_oa_location, ...(body.oa_locations ?? [])].filter(Boolean) as Array<{ url_for_pdf?: string | null; url?: string | null }>;
  return [...new Set(locs.flatMap((l) => [l.url_for_pdf, l.url]).filter((u): u is string => !!u))];
}

/** Abstract of a work by DOI: Europe PMC (covers PubMed and preprints), then OpenAlex. */
export async function abstractByDoi(deps: Deps, doi: string): Promise<{ text: string; source: 'europepmc' | 'openalex'; url: string } | undefined> {
  const ep = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
  ep.searchParams.set('query', `DOI:"${doi}"`);
  ep.searchParams.set('format', 'json');
  ep.searchParams.set('resultType', 'core');
  ep.searchParams.set('pageSize', '1');
  const res = await deps.http.get(ep.toString(), { limitKey: 'europepmc', cacheTtlMs: TTL.metadata, timeoutMs: 20_000 });
  if (res.status === 200) {
    const r = res.json<{ resultList?: { result?: Array<{ abstractText?: string; id?: string; source?: string }> } }>().resultList?.result?.[0];
    if (r?.abstractText && r.abstractText.length > 100) {
      return { text: r.abstractText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), source: 'europepmc', url: `https://europepmc.org/article/${r.source ?? 'MED'}/${r.id ?? ''}` };
    }
  }
  const oa = new URL(`https://api.openalex.org/works/doi:${doi}`);
  oa.searchParams.set('select', 'id,abstract_inverted_index');
  if (deps.config.openAlexApiKey) oa.searchParams.set('api_key', deps.config.openAlexApiKey);
  const r2 = await deps.http.get(oa.toString(), { limitKey: 'openalex', cacheTtlMs: TTL.metadata });
  if (r2.status !== 200) return undefined;
  const w = r2.json<{ id?: string; abstract_inverted_index?: Record<string, number[]> | null }>();
  const inv = w.abstract_inverted_index;
  if (!inv) return undefined;
  const words: string[] = [];
  for (const [word, positions] of Object.entries(inv)) for (const p of positions) words[p] = word;
  const text = words.filter(Boolean).join(' ');
  return text.length > 100 ? { text, source: 'openalex', url: w.id ?? `https://openalex.org/works/doi:${doi}` } : undefined;
}
