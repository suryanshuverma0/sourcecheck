import type { HttpClient } from './http.js';
import { NetError } from './errors.js';

const AGENT_TOKEN = 'sourcecheck';
const DAY = 24 * 60 * 60 * 1000;

interface Rule {
  allow: boolean;
  path: string;
}

/** Returns the rules that apply to SourceCheck: its own group if present, otherwise "*". */
export function parseRobots(txt: string): Rule[] {
  const groups: Array<{ agents: string[]; rules: Rule[] }> = [];
  let cur: { agents: string[]; rules: Rule[] } | undefined;
  let lastWasAgent = false;
  for (const rawLine of txt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const field = m[1]!.toLowerCase();
    const value = m[2]!.trim();
    if (field === 'user-agent') {
      if (!cur || !lastWasAgent) {
        cur = { agents: [], rules: [] };
        groups.push(cur);
      }
      cur.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if ((field === 'allow' || field === 'disallow') && cur) {
      lastWasAgent = false;
      if (field === 'disallow' && value === '') continue; // "Disallow:" (empty) allows everything.
      cur.rules.push({ allow: field === 'allow', path: value });
    } else {
      lastWasAgent = false;
    }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && AGENT_TOKEN.includes(a)));
  const chosen = mine.length > 0 ? mine : groups.filter((g) => g.agents.includes('*'));
  return chosen.flatMap((g) => g.rules);
}

function ruleMatches(rulePath: string, path: string): number {
  // Supports "*" wildcards and "$" end anchors; returns the match length or -1.
  const anchored = rulePath.endsWith('$');
  const body = anchored ? rulePath.slice(0, -1) : rulePath;
  const re = new RegExp('^' + body.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + (anchored ? '$' : ''));
  return re.test(path) ? body.length : -1;
}

export function isAllowed(rules: Rule[], path: string): boolean {
  let best: Rule | undefined;
  let bestLen = -1;
  for (const r of rules) {
    const len = ruleMatches(r.path, path);
    if (len > bestLen || (len === bestLen && r.allow)) {
      best = r;
      bestLen = len;
    }
  }
  return best ? best.allow : true;
}

/** Throws NetError('robots_disallowed') when robots.txt forbids fetching this URL. */
export async function assertRobotsAllowed(http: HttpClient, url: string): Promise<void> {
  const u = new URL(url);
  let txt = '';
  // RFC 9309: 4xx means no restrictions; 5xx or unreachable means assume full disallow.
  let res;
  try {
    res = await http.get(`${u.origin}/robots.txt`, { untrusted: true, cacheTtlMs: DAY, maxBytes: 512 * 1024, retry: false });
  } catch (err) {
    if (err instanceof NetError && (err.kind === 'dns' || err.kind === 'blocked_address' || err.kind === 'invalid_url')) throw err;
    throw new NetError('robots_disallowed', `Could not read ${u.hostname}/robots.txt, so the page was not fetched (${(err as Error).message}).`);
  }
  if (res.status >= 500) {
    throw new NetError('robots_disallowed', `${u.hostname}/robots.txt returned HTTP ${res.status}, so the page was not fetched.`);
  }
  if (res.status === 200) txt = res.text();
  const path = u.pathname + u.search;
  if (!isAllowed(parseRobots(txt), path)) {
    throw new NetError('robots_disallowed', `${u.hostname} asks automated tools not to fetch this page (robots.txt).`);
  }
}
