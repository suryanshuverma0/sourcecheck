#!/usr/bin/env node
import { createServer as createHttpServer } from 'node:http';
import { parseArgs } from 'node:util';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { hostHeaderValidation, originValidation, toNodeHandler } from '@modelcontextprotocol/node';
import { loadConfig, VERSION } from './config.js';
import { HttpClient } from './net/http.js';
import { Limiter } from './net/limiter.js';
import { DiskCache, MemoryCache } from './net/cache.js';
import { replayFetch, recordingFetch } from './net/fixtures.js';
import { createServer, type Mode } from './server.js';
import type { Deps } from './deps.js';

const HELP = `sourcecheck-mcp ${VERSION}: citation, retraction, link and quote checks over MCP.

Usage:
  sourcecheck-mcp                       Run over stdio (default; used by the Claude plugin)
  sourcecheck-mcp --transport http      Run Streamable HTTP on 127.0.0.1:3333/mcp
      --port <n>                        Port (default 3333)
      --host <addr>                     Bind address (default 127.0.0.1)
      --allowed-hosts <a,b>             Host/Origin names accepted when binding beyond localhost

Environment:
  SOURCECHECK_CONTACT_EMAIL             Contact email sent to Crossref, NCBI and Unpaywall
  SOURCECHECK_OPENALEX_API_KEY          Optional free OpenAlex key (higher daily budget)
  SOURCECHECK_CACHE=false               Disable the on-disk response cache
  SOURCECHECK_CACHE_DIR                 Cache location (default: plugin data dir or ~/.cache/sourcecheck)
`;

function buildDeps(mode: Mode): Deps {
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

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      transport: { type: 'string', default: 'stdio' },
      port: { type: 'string', default: '3333' },
      host: { type: 'string', default: '127.0.0.1' },
      'allowed-hosts': { type: 'string' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  });
  if (values.help) {
    process.stdout.write(HELP);
    return;
  }
  if (values.version) {
    process.stdout.write(`${VERSION}\n`);
    return;
  }

  if (values.transport === 'stdio') {
    const deps = buildDeps('stdio');
    const server = createServer(deps, 'stdio');
    await server.connect(new StdioServerTransport());
    console.error(`sourcecheck-mcp ${VERSION} running on stdio`);
    return;
  }

  if (values.transport !== 'http') throw new Error(`Unknown transport "${values.transport}". Use stdio or http.`);
  const port = Number(values.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`Invalid port "${values.port}".`);
  const host = values.host!;
  const local = ['127.0.0.1', 'localhost', '::1'].includes(host);
  const allowed = values['allowed-hosts']?.split(',').map((s) => s.trim()).filter(Boolean) ?? [];
  if (!local && allowed.length === 0) {
    throw new Error('Binding beyond localhost requires --allowed-hosts (DNS-rebinding protection). Put authentication in front of a public deployment.');
  }
  const names = local ? ['localhost', '127.0.0.1', '[::1]', '::1', ...allowed] : allowed;
  const validateHost = hostHeaderValidation(names);
  const validateOrigin = originValidation(names);

  const deps = buildDeps('http');
  const handler = createMcpHandler(() => createServer(deps, 'http'));
  const nodeHandler = toNodeHandler(handler);
  const httpServer = createHttpServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    if (path !== '/mcp') {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found. The MCP endpoint is /mcp.\n');
      return;
    }
    if (!validateHost(req, res) || !validateOrigin(req, res)) return;
    void nodeHandler(req, res);
  });
  httpServer.listen(port, host, () => console.error(`sourcecheck-mcp ${VERSION} listening on http://${host}:${port}/mcp`));
  const stop = async () => {
    await handler.close();
    httpServer.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((err: unknown) => {
  console.error(`sourcecheck-mcp: ${(err as Error).message}`);
  process.exit(1);
});
