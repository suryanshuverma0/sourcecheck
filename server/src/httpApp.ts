/**
 * The public Streamable HTTP endpoint, shared by `--transport http` and the hosted deployment.
 * Stateless: every request gets a fresh MCP server over shared deps (HTTP client, rate limiter,
 * in-memory cache of public API responses). It never logs or stores request bodies.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { hostHeaderValidation, originValidation, toNodeHandler } from '@modelcontextprotocol/node';
import { VERSION, PROJECT_URL } from './config.js';
import { createServer } from './server.js';
import type { Deps } from './deps.js';

export interface PublicHandlerOptions {
  /** Host names accepted in Host/Origin headers (DNS-rebinding protection). */
  allowedHosts: string[];
  /** Requests per client per minute. */
  perClientPerMinute?: number;
  /** Largest accepted request body, in bytes. */
  maxBodyBytes?: number;
}

/** Fixed-window counter per client, bounded in size. */
class ClientLimiter {
  private windows = new Map<string, { start: number; count: number }>();
  constructor(private readonly perMinute: number) {}
  allow(client: string, now = Date.now()): boolean {
    const w = this.windows.get(client);
    if (!w || now - w.start >= 60_000) {
      if (this.windows.size > 10_000) this.windows.clear();
      this.windows.set(client, { start: now, count: 1 });
      return true;
    }
    w.count++;
    return w.count <= this.perMinute;
  }
}

function clientId(req: IncomingMessage): string {
  const h = req.headers;
  const fwd = (h['x-vercel-forwarded-for'] ?? h['x-forwarded-for'] ?? h['x-real-ip']) as string | string[] | undefined;
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim();
  return first || req.socket.remoteAddress || 'unknown';
}

const INFO = `SourceCheck MCP server ${VERSION}

Checks that a document's citations, claims, quotes and links are real, using Crossref
(with Retraction Watch data), OpenAlex, PubMed, Europe PMC and Unpaywall.

MCP endpoint: /mcp (Streamable HTTP)
Source and privacy: ${PROJECT_URL}
This server keeps no logs of request contents and stores nothing.
`;

export function createPublicHandler(deps: Deps, opts: PublicHandlerOptions) {
  const names = opts.allowedHosts;
  const validateHost = hostHeaderValidation(names);
  const validateOrigin = originValidation(names);
  const limiter = new ClientLimiter(opts.perClientPerMinute ?? 60);
  const maxBody = opts.maxBodyBytes ?? 2 * 1024 * 1024;
  const mcp = toNodeHandler(createMcpHandler(() => createServer(deps, 'http')));

  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const path = (req.url ?? '/').split('?')[0];
    if (path === '/' || path === '/health') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }).end(path === '/health' ? 'ok\n' : INFO);
      return;
    }
    if (path !== '/mcp' && path !== '/api/mcp') {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found. The MCP endpoint is /mcp.\n');
      return;
    }
    if (!validateHost(req, res) || !validateOrigin(req, res)) return;
    if (Number(req.headers['content-length'] ?? 0) > maxBody) {
      res.writeHead(413, { 'content-type': 'text/plain' }).end('Request too large.\n');
      return;
    }
    if (!limiter.allow(clientId(req))) {
      res.writeHead(429, { 'content-type': 'text/plain', 'retry-after': '60' }).end('Too many requests. Try again in a minute.\n');
      return;
    }
    await mcp(req, res);
  };
}
