import { fetch as undiciFetch, type Dispatcher } from 'undici';
import { NetError } from './errors.js';
import { Limiter } from './limiter.js';
import { cacheKey, type CacheStore } from './cache.js';
import { assertPublicUrl, guardedDispatcher, systemResolver, type Resolver } from './ssrf.js';

/** The subset of fetch this client needs. Injected in tests to replay recorded responses. */
export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; signal: AbortSignal; redirect: 'manual' | 'follow'; dispatcher?: Dispatcher },
) => Promise<Response>;

export interface HttpResponse {
  url: string;
  status: number;
  headers: Record<string, string>;
  body: Uint8Array;
  truncated: boolean;
  fromCache: boolean;
  redirects: string[];
  text(): string;
  json<T = unknown>(): T;
}

export interface GetOptions {
  /** Rate-limit bucket; defaults to the hostname. */
  limitKey?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxBytes?: number;
  /** Cache successful (200) and not-found (404/410) responses for this long. */
  cacheTtlMs?: number;
  /** Retry 429, 5xx and network errors with backoff. Default true. */
  retry?: boolean;
  /**
   * Fetch an arbitrary, user-supplied URL: check the address is public on every hop and follow
   * redirects manually (max 5). Default false (trusted API endpoints).
   */
  untrusted?: boolean;
}

export interface HttpClientOptions {
  userAgent: string;
  limiter?: Limiter;
  cache?: CacheStore;
  fetchImpl?: FetchLike;
  resolve?: Resolver;
  allowPrivateNetwork?: boolean;
  timeoutMs?: number;
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
}

const KEEP_HEADERS = [
  'content-type',
  'location',
  'retry-after',
  'x-rate-limit-limit',
  'x-rate-limit-interval',
  'x-concurrency-limit',
  'cf-mitigated',
  'server',
];

const MAX_REDIRECTS = 5;

function makeResponse(
  url: string,
  status: number,
  headers: Record<string, string>,
  body: Uint8Array,
  truncated: boolean,
  fromCache: boolean,
  redirects: string[],
): HttpResponse {
  return {
    url,
    status,
    headers,
    body,
    truncated,
    fromCache,
    redirects,
    text: () => new TextDecoder('utf-8', { fatal: false }).decode(body),
    json: <T>() => {
      const t = new TextDecoder().decode(body);
      try {
        return JSON.parse(t) as T;
      } catch {
        throw new NetError('http', `Expected JSON from ${new URL(url).hostname} but got something else (HTTP ${status}).`, status);
      }
    },
  };
}

async function readCapped(res: Response, maxBytes: number): Promise<{ body: Uint8Array; truncated: boolean }> {
  if (!res.body) return { body: new Uint8Array(), truncated: false };
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (total + value.byteLength > maxBytes) {
      chunks.push(value.subarray(0, maxBytes - total));
      total = maxBytes;
      truncated = true;
      await reader.cancel();
      break;
    }
    chunks.push(value);
    total += value.byteLength;
  }
  const body = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    body.set(c, off);
    off += c.byteLength;
  }
  return { body, truncated };
}

function pickHeaders(h: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of KEEP_HEADERS) {
    const v = h.get(k);
    if (v !== null) out[k] = v;
  }
  return out;
}

function classifyFetchError(err: unknown, host: string, timeoutMs: number): NetError {
  if (err instanceof NetError) return err;
  const e = err as { name?: string; code?: string; cause?: { code?: string; message?: string } };
  if (e.name === 'TimeoutError' || e.name === 'AbortError') {
    return new NetError('timeout', `${host} did not respond within ${Math.round(timeoutMs / 1000)} s.`);
  }
  const cause = e.cause as unknown;
  if (cause instanceof NetError) return cause;
  const code = e.cause?.code ?? e.code;
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return new NetError('dns', `The domain "${host}" does not resolve (${code}).`);
  }
  return new NetError('network', `Could not connect to ${host} (${code ?? e.cause?.message ?? (err as Error).message}).`);
}

export class HttpClient {
  private readonly limiter: Limiter;
  private readonly fetchImpl: FetchLike;
  private readonly resolve: Resolver;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly sleep: (ms: number) => Promise<void>;
  private guarded?: Dispatcher;

  constructor(private readonly opts: HttpClientOptions) {
    this.limiter = opts.limiter ?? new Limiter();
    this.fetchImpl = opts.fetchImpl ?? (undiciFetch as unknown as FetchLike);
    this.resolve = opts.resolve ?? systemResolver;
    this.timeoutMs = opts.timeoutMs ?? 10_000;
    this.maxRetries = opts.maxRetries ?? 3;
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  async get(url: string, o: GetOptions = {}): Promise<HttpResponse> {
    const key = cacheKey(url);
    if (o.cacheTtlMs && this.opts.cache) {
      const hit = await this.opts.cache.get(key);
      // Each caller states how fresh it needs the data; an older entry is refetched.
      if (hit && Date.now() - hit.storedAt < o.cacheTtlMs) {
        return makeResponse(hit.url, hit.status, hit.headers, Buffer.from(hit.bodyBase64, 'base64'), false, true, []);
      }
    }
    const res = o.untrusted ? await this.getUntrusted(url, o) : await this.getWithRetry(url, o, url);
    if (o.cacheTtlMs && this.opts.cache && !res.truncated && [200, 404, 410].includes(res.status)) {
      const now = Date.now();
      await this.opts.cache.set(key, {
        url: res.url,
        status: res.status,
        headers: res.headers,
        bodyBase64: Buffer.from(res.body).toString('base64'),
        storedAt: now,
        expiresAt: now + o.cacheTtlMs,
      });
    }
    return res;
  }

  private async getUntrusted(url: string, o: GetOptions): Promise<HttpResponse> {
    const allowPrivate = this.opts.allowPrivateNetwork ?? false;
    this.guarded ??= guardedDispatcher(allowPrivate);
    const redirects: string[] = [];
    let current = url;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const u = await assertPublicUrl(current, { allowPrivate, resolve: this.resolve });
      const res = await this.getWithRetry(u.toString(), { ...o, limitKey: o.limitKey ?? u.hostname }, url, 'manual');
      const loc = res.headers['location'];
      if (res.status >= 300 && res.status < 400 && loc) {
        redirects.push(u.toString());
        current = new URL(loc, u).toString();
        continue;
      }
      res.redirects.push(...redirects);
      return res;
    }
    throw new NetError('too_many_redirects', `More than ${MAX_REDIRECTS} redirects starting from ${url}.`);
  }

  private async getWithRetry(
    url: string,
    o: GetOptions,
    originalUrl: string,
    redirect: 'manual' | 'follow' = 'follow',
  ): Promise<HttpResponse> {
    const host = new URL(url).hostname;
    const limitKey = o.limitKey ?? host;
    const timeoutMs = o.timeoutMs ?? this.timeoutMs;
    const maxBytes = o.maxBytes ?? 5 * 1024 * 1024;
    const retries = o.retry === false ? 0 : this.maxRetries;
    let lastErr: NetError | undefined;

    for (let attempt = 0; attempt <= retries; attempt++) {
      const release = await this.limiter.acquire(limitKey);
      let res: Response;
      try {
        res = await this.fetchImpl(url, {
          method: 'GET',
          headers: { 'user-agent': this.opts.userAgent, accept: '*/*', ...o.headers },
          signal: AbortSignal.timeout(timeoutMs),
          redirect,
          ...(o.untrusted && this.guarded ? { dispatcher: this.guarded } : {}),
        });
      } catch (err) {
        release();
        lastErr = classifyFetchError(err, host, timeoutMs);
        // DNS failures, blocked addresses and bad URLs will not fix themselves.
        if (['dns', 'blocked_address', 'invalid_url'].includes(lastErr.kind)) throw lastErr;
        if (attempt < retries) await this.sleep(this.backoff(attempt));
        continue;
      }
      let body: Uint8Array;
      let truncated: boolean;
      try {
        ({ body, truncated } = await readCapped(res, maxBytes));
      } catch (err) {
        release();
        lastErr = classifyFetchError(err, host, timeoutMs);
        if (attempt < retries) await this.sleep(this.backoff(attempt));
        continue;
      }
      release();
      const headers = pickHeaders(res.headers);
      this.adapt(limitKey, headers);

      const retryable = res.status === 429 || (res.status >= 500 && res.status !== 501);
      if (retryable && attempt < retries && !o.untrusted) {
        lastErr = new NetError(res.status === 429 ? 'rate_limited' : 'http', `${host} returned HTTP ${res.status}.`, res.status);
        await this.sleep(this.backoff(attempt, headers['retry-after'], res.status === 429));
        continue;
      }
      return makeResponse(res.url || url, res.status, headers, body, truncated, false, []);
    }
    throw lastErr ?? new NetError('network', `Request to ${host} failed (${originalUrl}).`);
  }

  /** Exponential backoff with jitter, honouring Retry-After (capped at 20 s). */
  private backoff(attempt: number, retryAfter?: string, rateLimited = false): number {
    if (retryAfter) {
      const secs = Number(retryAfter);
      if (Number.isFinite(secs) && secs >= 0) return Math.min(secs * 1000, 20_000);
    }
    // Rate limiting needs a longer pause than a transient server error.
    const cap = Math.min(16_000, (rateLimited ? 2000 : 500) * 2 ** attempt);
    return Math.round(cap / 2 + (Math.random() * cap) / 2);
  }

  private adapt(key: string, h: Record<string, string>): void {
    const limit = Number(h['x-rate-limit-limit']);
    const interval = h['x-rate-limit-interval'];
    const conc = Number(h['x-concurrency-limit']);
    const secs = interval ? Number(interval.replace(/s$/, '')) : 1;
    if (Number.isFinite(limit) && limit > 0 && Number.isFinite(secs) && secs > 0) {
      this.limiter.tighten(key, { rate: limit / secs });
    }
    if (Number.isFinite(conc) && conc > 0) this.limiter.tighten(key, { concurrency: conc });
  }
}
