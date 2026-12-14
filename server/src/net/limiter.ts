/** Per-key rate (requests/second) and concurrency limiter. */
export interface LimitSpec {
  rate: number;
  concurrency: number;
}

interface KeyState extends LimitSpec {
  active: number;
  nextAt: number;
  queue: Array<() => void>;
  timer?: NodeJS.Timeout;
}

export const DEFAULT_LIMITS: Record<string, LimitSpec> = {
  // Crossref polite pool: 3/s for queries, 10/s for DOI lookups, 3 concurrent. We stay below the stricter figure.
  crossref: { rate: 2, concurrency: 2 },
  // OpenAlex allows 10/s without a key; stay well below.
  openalex: { rate: 5, concurrency: 2 },
  // NCBI E-utilities: 3/s without an API key.
  pubmed: { rate: 3, concurrency: 1 },
  europepmc: { rate: 5, concurrency: 2 },
  unpaywall: { rate: 5, concurrency: 2 },
};

/** Arbitrary web hosts (check_url, find_quote). */
export const WEB_LIMIT: LimitSpec = { rate: 2, concurrency: 2 };

export class Limiter {
  private readonly states = new Map<string, KeyState>();

  constructor(
    private readonly limits: Record<string, LimitSpec> = DEFAULT_LIMITS,
    private readonly fallback: LimitSpec = WEB_LIMIT,
  ) {}

  private state(key: string): KeyState {
    let s = this.states.get(key);
    if (!s) {
      const spec = this.limits[key] ?? this.fallback;
      s = { ...spec, active: 0, nextAt: 0, queue: [] };
      this.states.set(key, s);
    }
    return s;
  }

  /** Lower the limits for a key from server-sent headers; never raises them. */
  tighten(key: string, spec: Partial<LimitSpec>): void {
    const s = this.state(key);
    if (spec.rate !== undefined && spec.rate > 0 && spec.rate < s.rate) s.rate = spec.rate;
    if (spec.concurrency !== undefined && spec.concurrency > 0 && spec.concurrency < s.concurrency) {
      s.concurrency = spec.concurrency;
    }
  }

  /** Resolves with a release function once a slot is free and the rate allows. */
  acquire(key: string): Promise<() => void> {
    const s = this.state(key);
    return new Promise((resolve) => {
      s.queue.push(() => {
        let released = false;
        resolve(() => {
          if (released) return;
          released = true;
          s.active--;
          this.pump(s);
        });
      });
      this.pump(s);
    });
  }

  private pump(s: KeyState): void {
    while (s.active < s.concurrency && s.queue.length > 0) {
      const now = Date.now();
      if (now < s.nextAt) {
        if (!s.timer) {
          s.timer = setTimeout(() => {
            s.timer = undefined;
            this.pump(s);
          }, s.nextAt - now);
        }
        return;
      }
      const next = s.queue.shift()!;
      s.active++;
      s.nextAt = now + 1000 / s.rate;
      next();
    }
  }
}
