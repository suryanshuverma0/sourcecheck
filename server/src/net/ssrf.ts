import { lookup } from 'node:dns';
import { promisify } from 'node:util';
import { isIP } from 'node:net';
import { Agent } from 'undici';
import { NetError } from './errors.js';

const lookupAll = promisify(lookup);

const ALLOWED_PORTS = new Set(['', '80', '443', '8080', '8443']);

function v4ToInt(ip: string): number {
  return ip.split('.').reduce((acc, o) => (acc << 8) + Number(o), 0) >>> 0;
}

const V4_BLOCKS: Array<[string, number]> = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

function v4Private(ip: string): boolean {
  const n = v4ToInt(ip);
  return V4_BLOCKS.some(([base, bits]) => {
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (n & mask) === (v4ToInt(base) & mask);
  });
}

function expandV6(ip: string): number[] {
  let addr = ip.toLowerCase();
  const zone = addr.indexOf('%');
  if (zone >= 0) addr = addr.slice(0, zone);
  // Embedded IPv4 tail.
  const v4 = addr.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const n = v4ToInt(v4[1]!);
    addr = addr.slice(0, -v4[1]!.length) + ((n >>> 16) & 0xffff).toString(16) + ':' + (n & 0xffff).toString(16);
  }
  const [head, tail] = addr.split('::') as [string, string | undefined];
  const h = head ? head.split(':') : [];
  const t = tail !== undefined && tail !== '' ? tail.split(':') : [];
  const fill = tail !== undefined ? new Array(8 - h.length - t.length).fill('0') : [];
  return [...h, ...fill, ...t].map((x) => parseInt(x || '0', 16));
}

function v6Private(ip: string): boolean {
  const g = expandV6(ip);
  if (g.length !== 8 || g.some((x) => Number.isNaN(x))) return true; // Unparseable: refuse.
  const [a, b] = g as [number, number, ...number[]];
  if (g.every((x) => x === 0)) return true; // ::
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true; // ::1
  // IPv4-mapped (::ffff:a.b.c.d) and NAT64 (64:ff9b::/96): check the embedded IPv4.
  const embedded = `${g[6]! >> 8}.${g[6]! & 0xff}.${g[7]! >> 8}.${g[7]! & 0xff}`;
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return v4Private(embedded);
  if (a === 0x64 && b === 0xff9b) return v4Private(embedded);
  if ((a & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((a & 0xffc0) === 0xfe80) return true; // fe80::/10 link local
  if ((a & 0xff00) === 0xff00) return true; // multicast
  if (a === 0x2001 && b === 0x0db8) return true; // documentation
  return false;
}

export function isPrivateAddress(ip: string): boolean {
  const fam = isIP(ip);
  if (fam === 4) return v4Private(ip);
  if (fam === 6) return v6Private(ip);
  return true;
}

export type Resolver = (hostname: string) => Promise<string[]>;

export const systemResolver: Resolver = async (hostname) => {
  try {
    const res = await lookupAll(hostname, { all: true });
    return res.map((r) => r.address);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    throw new NetError('dns', `The domain "${hostname}" does not resolve (${code ?? 'DNS error'}).`);
  }
};

/** Checks that a URL is safe to fetch: http(s), common port, no credentials, public address. */
export async function assertPublicUrl(
  raw: string,
  opts: { allowPrivate: boolean; resolve: Resolver },
): Promise<URL> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new NetError('invalid_url', `Not a valid URL: "${raw.slice(0, 200)}"`);
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    throw new NetError('invalid_url', `Only http and https links can be checked (got ${u.protocol}).`);
  }
  if (u.username || u.password) {
    throw new NetError('invalid_url', 'Links containing a username or password are not fetched.');
  }
  if (!ALLOWED_PORTS.has(u.port)) {
    throw new NetError('blocked_address', `Port ${u.port} is not fetched; only standard web ports are allowed.`);
  }
  if (opts.allowPrivate) return u;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new NetError('blocked_address', `"${host}" is a local or private address and is not fetched.`);
  }
  const addrs = isIP(host) ? [host] : await opts.resolve(host);
  if (addrs.length === 0) throw new NetError('dns', `The domain "${host}" does not resolve.`);
  if (addrs.some(isPrivateAddress)) {
    throw new NetError('blocked_address', `"${host}" points to a private or local network address and is not fetched.`);
  }
  return u;
}

type LookupCb = (err: Error | null, address: string | Array<{ address: string; family: number }>, family?: number) => void;

/**
 * An undici dispatcher whose DNS lookup refuses private addresses. This closes the gap between
 * the pre-check in assertPublicUrl and the actual connection (DNS rebinding).
 */
export function guardedDispatcher(allowPrivate: boolean): Agent {
  return new Agent({
    connect: {
      lookup(hostname: string, options: { all?: boolean }, cb: LookupCb) {
        lookup(hostname, { all: true }, (err, addresses) => {
          if (err) return cb(err, '', 0);
          const bad = !allowPrivate && addresses.some((a) => isPrivateAddress(a.address));
          if (bad) {
            return cb(new NetError('blocked_address', `"${hostname}" resolves to a private address.`), '', 0);
          }
          if (options?.all) return cb(null, addresses);
          const first = addresses[0];
          if (!first) return cb(new NetError('dns', `"${hostname}" did not resolve.`), '', 0);
          cb(null, first.address, first.family);
        });
      },
    } as never,
  });
}
