import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fetch as undiciFetch } from 'undici';
import { cacheKey } from './cache.js';
import type { FetchLike } from './http.js';

/**
 * Recorded HTTP responses so tests and the evaluation run offline.
 * Identity parameters (mailto, email, api_key, tool) are stripped from keys and stored URLs.
 */
export interface Fixture {
  url: string;
  status?: number;
  headers?: Record<string, string>;
  bodyBase64?: string;
  error?: { name: string; code?: string; message: string };
}

function redact(url: string): string {
  try {
    const u = new URL(url);
    for (const p of ['mailto', 'email', 'api_key', 'tool']) u.searchParams.delete(p);
    return u.toString();
  } catch {
    return url;
  }
}

function fixturePath(dir: string, url: string): string {
  return join(dir, `${cacheKey(url).slice(0, 24)}.json`);
}

export class MissingFixtureError extends Error {
  constructor(url: string) {
    super(`No recorded response for ${redact(url)}. Run "npm run record" to record fixtures.`);
    this.name = 'MissingFixtureError';
  }
}

export function replayFetch(dir: string): FetchLike {
  return async (url) => {
    const p = fixturePath(dir, url);
    if (!existsSync(p)) throw new MissingFixtureError(url);
    const fx = JSON.parse(readFileSync(p, 'utf8')) as Fixture;
    if (fx.error) {
      const e = new Error(fx.error.message) as Error & { cause?: unknown };
      e.name = fx.error.name;
      e.cause = { code: fx.error.code, message: fx.error.message };
      throw e;
    }
    const body = fx.bodyBase64 ? Buffer.from(fx.bodyBase64, 'base64') : new Uint8Array();
    const res = new Response(fx.status === 204 || fx.status === 304 ? null : body, {
      status: fx.status ?? 200,
      headers: fx.headers ?? {},
    });
    Object.defineProperty(res, 'url', { value: fx.url });
    return res;
  };
}

export function recordingFetch(dir: string, inner: FetchLike = undiciFetch as unknown as FetchLike): FetchLike {
  mkdirSync(dir, { recursive: true });
  return async (url, init) => {
    const p = fixturePath(dir, url);
    try {
      const res = await inner(url, init);
      const buf = Buffer.from(await res.arrayBuffer());
      const headers: Record<string, string> = {};
      res.headers.forEach((v, k) => {
        if (!['set-cookie', 'date', 'expires', 'etag', 'last-modified', 'age', 'content-encoding', 'content-length', 'transfer-encoding'].includes(k)) {
          headers[k] = v;
        }
      });
      const fx: Fixture = {
        url: redact(res.url || url),
        status: res.status,
        headers,
        bodyBase64: buf.toString('base64'),
      };
      writeFileSync(p, JSON.stringify(fx, null, 1));
      const out = new Response(res.status === 204 || res.status === 304 ? null : buf, { status: res.status, headers });
      Object.defineProperty(out, 'url', { value: res.url || url });
      return out;
    } catch (err) {
      const e = err as Error & { cause?: { code?: string } };
      if (e.name !== 'TimeoutError' && e.name !== 'AbortError') {
        const fx: Fixture = { url: redact(url), error: { name: e.name, code: e.cause?.code, message: e.message } };
        writeFileSync(p, JSON.stringify(fx, null, 1));
      }
      throw err;
    }
  };
}
