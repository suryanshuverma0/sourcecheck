import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, stat, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';

export interface CachedResponse {
  url: string;
  status: number;
  headers: Record<string, string>;
  bodyBase64: string;
  storedAt: number;
  expiresAt: number;
}

export interface CacheStore {
  get(key: string): Promise<CachedResponse | undefined>;
  set(key: string, value: CachedResponse): Promise<void>;
}

/** Query parameters that identify the caller; they never become part of a cache or fixture key. */
const IDENTITY_PARAMS = ['mailto', 'email', 'api_key', 'tool'];

export function cacheKey(url: string): string {
  let canonical = url;
  try {
    const u = new URL(url);
    for (const p of IDENTITY_PARAMS) u.searchParams.delete(p);
    u.searchParams.sort();
    canonical = u.toString();
  } catch {
    // Not a URL: hash as is.
  }
  return createHash('sha256').update(canonical).digest('hex');
}

export class MemoryCache implements CacheStore {
  private readonly map = new Map<string, CachedResponse>();
  constructor(private readonly maxEntries = 2000) {}

  async get(key: string): Promise<CachedResponse | undefined> {
    const v = this.map.get(key);
    if (!v) return undefined;
    if (v.expiresAt < Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    // Refresh LRU position.
    this.map.delete(key);
    this.map.set(key, v);
    return v;
  }

  async set(key: string, value: CachedResponse): Promise<void> {
    this.map.delete(key);
    this.map.set(key, value);
    while (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value as string;
      this.map.delete(oldest);
    }
  }
}

/**
 * On-disk cache of public API responses. Never stores the user's document.
 * Bounded by maxBytes; oldest files are evicted first.
 */
export class DiskCache implements CacheStore {
  private writes = 0;
  constructor(
    private readonly dir: string,
    private readonly maxBytes = 50 * 1024 * 1024,
  ) {}

  private path(key: string): string {
    return join(this.dir, key.slice(0, 2), `${key}.json`);
  }

  async get(key: string): Promise<CachedResponse | undefined> {
    let raw: string;
    try {
      raw = await readFile(this.path(key), 'utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw err;
    }
    let v: CachedResponse;
    try {
      v = JSON.parse(raw) as CachedResponse;
    } catch {
      // A torn write: drop the entry and refetch.
      await rm(this.path(key), { force: true });
      return undefined;
    }
    if (v.expiresAt < Date.now()) {
      await rm(this.path(key), { force: true });
      return undefined;
    }
    return v;
  }

  async set(key: string, value: CachedResponse): Promise<void> {
    const file = this.path(key);
    await mkdir(join(this.dir, key.slice(0, 2)), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(value));
    await rename(tmp, file);
    if (++this.writes % 100 === 0) await this.evict();
  }

  private async evict(): Promise<void> {
    const files: Array<{ path: string; size: number; mtime: number }> = [];
    for (const sub of await readdir(this.dir)) {
      const subdir = join(this.dir, sub);
      for (const f of await readdir(subdir)) {
        const p = join(subdir, f);
        const s = await stat(p);
        files.push({ path: p, size: s.size, mtime: s.mtimeMs });
      }
    }
    let total = files.reduce((a, f) => a + f.size, 0);
    files.sort((a, b) => a.mtime - b.mtime);
    for (const f of files) {
      if (total <= this.maxBytes) break;
      await rm(f.path, { force: true });
      total -= f.size;
    }
  }
}
