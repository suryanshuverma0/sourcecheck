import type { Deps } from '../deps.js';
import { TTL } from '../deps.js';
import { NetError, describeError } from '../net/errors.js';
import type { HttpResponse } from '../net/http.js';
import { assertRobotsAllowed } from '../net/robots.js';
import { htmlTitle, htmlToText, jatsToText } from '../text/html.js';
import { pdfToText } from '../text/pdf.js';
import { sanitizeUntrusted } from '../text/sanitize.js';
import { findQuoteInText, QUOTE_APPROX_THRESHOLD } from '../match/quote.js';
import { normalizeDoi } from '../match/normalize.js';
import { europePmcFullText, europePmcOpenAccess, unpaywallUrls } from '../sources/openaccess.js';
import { openAlexByDoi, openAccessUrls } from '../sources/openalex.js';
import type { SourceStatus } from '../sources/types.js';

const ACCEPT_DOC = 'text/html,application/xhtml+xml,application/pdf;q=0.9,text/plain;q=0.8,*/*;q=0.5';

// ---------- check_url ----------

export interface UrlResult {
  verdict: 'VERIFIED' | 'DEAD_LINK' | 'UNCHECKABLE';
  status: 'live' | 'redirected' | 'dead' | 'blocked' | 'error';
  url: string;
  final_url?: string;
  http_status?: number;
  redirect_chain: string[];
  content_type?: string;
  untrusted_title?: string;
  untrusted_excerpt?: string;
  injection_suspected?: boolean;
  note: string;
}

const CHALLENGE = /just a moment\.\.\.|attention required|verify you are (a )?human|are you a robot|captcha|access denied|cf-browser-verification|challenge-platform|request unsuccessful\. incapsula|pardon our interruption|perimeterx|datadome/i;
const SOFT_404 = /\b(page|file|article|document|resource)\s+(was\s+)?not\s+(be\s+)?found\b|\b404\b[^.]{0,40}\bnot\s+found|\bpage (you requested )?(does not|doesn't|no longer) exist|\bno longer available\b|\bpage (has been|was) (removed|deleted)\b/i;

function isPdf(res: HttpResponse): boolean {
  return /application\/pdf/i.test(res.headers['content-type'] ?? '') || Buffer.from(res.body.subarray(0, 5)).toString('latin1') === '%PDF-';
}

async function pageText(res: HttpResponse): Promise<{ title?: string; text: string; kind: 'html' | 'pdf' | 'text' }> {
  if (isPdf(res)) {
    const pdf = await pdfToText(res.body);
    const firstLine = pdf.text.split('\n').find((l) => l.trim().length > 10);
    return { title: firstLine?.trim(), text: pdf.text, kind: 'pdf' };
  }
  const ct = res.headers['content-type'] ?? '';
  const raw = res.text();
  if (/html|xml/i.test(ct) || /^\s*<(!doctype|html|\?xml)/i.test(raw)) {
    return { title: htmlTitle(raw), text: htmlToText(raw), kind: 'html' };
  }
  return { text: raw, kind: 'text' };
}

function pathDepth(u: string): number {
  try {
    return new URL(u).pathname.split('/').filter(Boolean).length;
  } catch {
    return 0;
  }
}

export async function checkUrl(deps: Deps, url: string): Promise<UrlResult> {
  const base = { url, redirect_chain: [] as string[] };
  let res: HttpResponse;
  try {
    res = await deps.http.get(url, {
      untrusted: true,
      maxBytes: 2 * 1024 * 1024,
      cacheTtlMs: TTL.url,
      headers: { accept: ACCEPT_DOC, 'accept-language': 'en;q=0.9,*;q=0.5' },
    });
  } catch (err) {
    if (err instanceof NetError) {
      if (err.kind === 'dns') return { ...base, verdict: 'DEAD_LINK', status: 'dead', note: err.message };
      if (err.kind === 'network' && /ECONNREFUSED|ENETUNREACH|EHOSTUNREACH/.test(err.message)) {
        return { ...base, verdict: 'DEAD_LINK', status: 'dead', note: `${err.message} No web server answers at this address.` };
      }
    }
    return { ...base, verdict: 'UNCHECKABLE', status: 'error', note: `The link could not be checked: ${describeError(err)}` };
  }

  const chain = res.redirects;
  const out = { ...base, final_url: res.url, http_status: res.status, redirect_chain: chain, content_type: res.headers['content-type'] };
  const challenge = res.headers['cf-mitigated'] === 'challenge';

  if (res.status === 404 || res.status === 410) {
    return { ...out, verdict: 'DEAD_LINK', status: 'dead', note: `The server says the page does not exist (HTTP ${res.status}).` };
  }
  if ([401, 403, 407, 429, 451].includes(res.status) || challenge || (res.status === 503 && CHALLENGE.test(res.text().slice(0, 20000)))) {
    return {
      ...out,
      verdict: 'UNCHECKABLE',
      status: 'blocked',
      note: `The site exists but blocks automated checks (HTTP ${res.status}${challenge ? ', bot challenge' : ''}). Open it in a browser to confirm.`,
    };
  }
  if (res.status >= 400) {
    return { ...out, verdict: 'UNCHECKABLE', status: 'error', note: `The server returned an error (HTTP ${res.status}); it may be temporary. Try the link in a browser.` };
  }

  let page: { title?: string; text: string; kind: string };
  try {
    page = await pageText(res);
  } catch (err) {
    return { ...out, verdict: 'VERIFIED', status: chain.length ? 'redirected' : 'live', note: `The link works, but its content could not be read: ${describeError(err)}` };
  }
  const title = sanitizeUntrusted(page.title, 300);
  const excerpt = sanitizeUntrusted(page.text, 1200);
  const content = {
    untrusted_title: title.text || undefined,
    untrusted_excerpt: excerpt.text || undefined,
    injection_suspected: title.injectionSuspected || excerpt.injectionSuspected || undefined,
  };
  const head = `${page.title ?? ''} ${page.text.slice(0, 600)}`;
  if (page.kind === 'html' && CHALLENGE.test(head) && page.text.length < 3000) {
    return { ...out, ...content, verdict: 'UNCHECKABLE', status: 'blocked', note: 'The site shows a bot-protection page instead of the content. Open it in a browser to confirm.' };
  }
  if (page.kind === 'html' && SOFT_404.test(head)) {
    return { ...out, ...content, verdict: 'DEAD_LINK', status: 'dead', note: 'The server answers, but the page says it was not found (a "soft 404").' };
  }
  if (chain.length > 0 && pathDepth(url) >= 1 && pathDepth(res.url) === 0) {
    return {
      ...out,
      ...content,
      verdict: 'UNCHECKABLE',
      status: 'redirected',
      note: 'The link redirects to the site\'s home page, so the original page has probably moved or been removed. Find its new address by hand.',
    };
  }
  // A JavaScript app shell answers 200 for any address, so a near-empty page proves nothing.
  if (page.kind === 'html' && pathDepth(res.url) >= 1 && page.text.replace(/\s+/g, ' ').trim().length < 200) {
    return {
      ...out,
      ...content,
      verdict: 'UNCHECKABLE',
      status: chain.length ? 'redirected' : 'live',
      note: 'The server answers, but the page has almost no readable text (it is probably built by JavaScript), so it cannot be confirmed that this address holds real content. Open it in a browser.',
    };
  }
  return {
    ...out,
    ...content,
    verdict: 'VERIFIED',
    status: chain.length ? 'redirected' : 'live',
    note: chain.length
      ? `The link works after ${chain.length} redirect(s). Whether the page supports the claim must be judged from its content.`
      : 'The link works. Whether the page supports the claim must be judged from its content.',
  };
}

// ---------- find_quote ----------

export interface QuoteResult {
  verdict: 'VERIFIED' | 'MISMATCH' | 'NOT_FOUND' | 'UNCHECKABLE';
  match: 'exact' | 'approximate' | 'absent' | 'unavailable';
  similarity?: number;
  untrusted_closest_passage?: string;
  injection_suspected?: boolean;
  retrieved_from?: { url: string; kind: 'html' | 'pdf' | 'jats' | 'text' };
  note: string;
  sources_checked: SourceStatus[];
}

export interface Retrieved {
  url: string;
  kind: 'html' | 'pdf' | 'jats' | 'text';
  text: string;
}

export async function fetchDocument(deps: Deps, url: string): Promise<Retrieved> {
  await assertRobotsAllowed(deps.http, url);
  const res = await deps.http.get(url, { untrusted: true, maxBytes: 20 * 1024 * 1024, cacheTtlMs: TTL.metadata, headers: { accept: ACCEPT_DOC } });
  if (res.status !== 200) {
    const blocked = [401, 403, 429, 451].includes(res.status) || res.headers['cf-mitigated'] === 'challenge';
    throw new NetError('http', blocked ? `${new URL(url).hostname} blocks automated access (HTTP ${res.status}).` : `${new URL(url).hostname} returned HTTP ${res.status}.`, res.status);
  }
  const page = await pageText(res);
  if (page.kind === 'html' && CHALLENGE.test(`${page.title ?? ''} ${page.text.slice(0, 600)}`) && page.text.length < 3000) {
    throw new NetError('http', `${new URL(url).hostname} shows a bot-protection page instead of the content.`);
  }
  return { url: res.url, kind: page.kind, text: page.text };
}

const doiUrl = /^(https?:\/\/)?(dx\.)?doi\.org\//i;

/** Open-access full text for a DOI, trying Europe PMC, OpenAlex and Unpaywall in turn. */
export async function retrieveByDoi(deps: Deps, doi: string, statuses: SourceStatus[]): Promise<Retrieved | undefined> {
  try {
    const { pmcid, isOpenAccess } = await europePmcOpenAccess(deps, doi);
    if (pmcid && isOpenAccess) {
      const xml = await europePmcFullText(deps, pmcid);
      if (xml) {
        statuses.push({ name: 'europepmc', status: 'ok', detail: `Open-access full text ${pmcid}` });
        return { url: `https://europepmc.org/article/PMC/${pmcid}`, kind: 'jats', text: jatsToText(xml) };
      }
    }
    statuses.push({ name: 'europepmc', status: 'no_match', detail: 'No open-access full text' });
  } catch (err) {
    statuses.push({ name: 'europepmc', status: 'error', detail: describeError(err) });
  }

  const candidates: string[] = [];
  try {
    const { raw } = await openAlexByDoi(deps, doi);
    const urls = raw ? openAccessUrls(raw) : [];
    candidates.push(...urls);
    statuses.push({ name: 'openalex', status: urls.length ? 'ok' : 'no_match', detail: urls.length ? undefined : 'No open-access location' });
  } catch (err) {
    statuses.push({ name: 'openalex', status: 'error', detail: describeError(err) });
  }
  try {
    const urls = await unpaywallUrls(deps, doi);
    candidates.push(...urls);
    statuses.push({ name: 'unpaywall', status: urls.length ? 'ok' : 'no_match', detail: urls.length ? undefined : 'No open-access location' });
  } catch (err) {
    statuses.push({ name: 'unpaywall', status: 'error', detail: describeError(err) });
  }
  // Prefer PDFs (full text) over landing pages.
  const ordered = [...new Set(candidates)].sort((a, b) => Number(/\.pdf($|\?)/i.test(b)) - Number(/\.pdf($|\?)/i.test(a))).slice(0, 4);
  for (const u of ordered) {
    try {
      const doc = await fetchDocument(deps, u);
      statuses.push({ name: 'web', status: 'ok', detail: u });
      return doc;
    } catch (err) {
      statuses.push({ name: 'web', status: 'error', detail: `${u}: ${describeError(err)}` });
    }
  }
  return undefined;
}

export async function findQuote(deps: Deps, quote: string, source: string): Promise<QuoteResult> {
  const statuses: SourceStatus[] = [];
  const words = quote.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (words.length < 3) {
    return { verdict: 'UNCHECKABLE', match: 'unavailable', note: 'The quote is too short to locate reliably (fewer than three words).', sources_checked: statuses };
  }
  const src = source.trim();
  const doi = doiUrl.test(src) || /^10\.\d{4,9}\//.test(src) || /^doi:/i.test(src) ? normalizeDoi(src) : undefined;

  let doc: Retrieved | undefined;
  if (doi) {
    doc = await retrieveByDoi(deps, doi, statuses);
    if (!doc) {
      return {
        verdict: 'UNCHECKABLE',
        match: 'unavailable',
        note: 'No open-access copy of this work could be retrieved (checked Europe PMC, OpenAlex and Unpaywall), so the quote cannot be checked automatically. Check it against the publisher\'s version.',
        sources_checked: statuses,
      };
    }
  } else {
    try {
      doc = await fetchDocument(deps, src);
      statuses.push({ name: 'web', status: 'ok', detail: doc.url });
    } catch (err) {
      statuses.push({ name: 'web', status: 'error', detail: describeError(err) });
      return { verdict: 'UNCHECKABLE', match: 'unavailable', note: `The source could not be retrieved: ${describeError(err)}`, sources_checked: statuses };
    }
  }

  const m = findQuoteInText(quote, doc.text);
  const passage = sanitizeUntrusted(m.passage, 600);
  const common = {
    similarity: m.similarity,
    untrusted_closest_passage: passage.text || undefined,
    injection_suspected: passage.injectionSuspected || undefined,
    retrieved_from: { url: doc.url, kind: doc.kind },
    sources_checked: statuses,
  };
  if (m.match === 'exact') {
    return { ...common, verdict: 'VERIFIED', match: 'exact', note: 'The quote appears word for word in the source.' };
  }
  if (m.match === 'approximate') {
    return {
      ...common,
      verdict: 'MISMATCH',
      match: 'approximate',
      note: `The quote appears with different wording (similarity ${m.similarity}, threshold ${QUOTE_APPROX_THRESHOLD}). The source's actual wording is in untrusted_closest_passage.`,
    };
  }
  if (doc.kind === 'html' && doc.text.length < 5000) {
    return {
      ...common,
      verdict: 'UNCHECKABLE',
      match: 'unavailable',
      note: 'Only a short page (likely an abstract or landing page) could be retrieved, not the full text, so the quote cannot be ruled out.',
    };
  }
  return {
    ...common,
    verdict: 'NOT_FOUND',
    match: 'absent',
    note: `Could not find this quote in the retrieved text (${doc.kind}, ${doc.text.length.toLocaleString('en-US')} characters). It may be from a different version of the work, or misattributed.`,
  };
}
