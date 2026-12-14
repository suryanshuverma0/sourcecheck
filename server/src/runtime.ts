/** Builds the shared dependencies (HTTP client, rate limiter, cache) for one transport. */
import { loadConfig } from './config.js';
import { HttpClient } from './net/http.js';
import { Limiter } from './net/limiter.js';
import { DiskCache, MemoryCache } from './net/cache.js';
import { replayFetch, recordingFetch } from './net/fixtures.js';
import type { Mode } from './server.js';
import type { Deps } from './deps.js';

export function buildDeps(mode: Mode): Deps {
  const config = loadConfig();
  const fixtures = process.env.SOURCECHECK_FIXTURES;
  const fixturesDir = process.env.SOURCECHECK_FIXTURES_DIR;
  if (fixtures && !fixturesDir) throw new Error('SOURCECHECK_FIXTURES requires SOURCECHECK_FIXTURES_DIR.');
  const fetchImpl =
    fixtures === 'replay' ? replayFetch(fixturesDir!) : fixtures === 'record' ? recordingFetch(fixturesDir!) : undefined;
  // In HTTP mode the cache stays in memory: a shared server must not keep one user's lookups on disk.
  const cache = !config.cacheEnabled || fixtures ? undefined : mode === 'http' ? new MemoryCache() : new DiskCache(config.cacheDir);
  const http = new HttpClient({
    userAgent: config.userAgent,
    limiter: new Limiter(),
    cache,
    fetchImpl,
    allowPrivateNetwork: mode === 'stdio' && config.allowPrivateNetwork,
    timeoutMs: config.requestTimeoutMs,
    maxRetries: config.maxRetries,
  });
  return { http, config };
}
