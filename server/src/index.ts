#!/usr/bin/env node
import { createServer as createHttpServer } from 'node:http';
import { parseArgs } from 'node:util';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { VERSION } from './config.js';
import { createServer } from './server.js';
import { buildDeps } from './runtime.js';
import { createPublicHandler } from './httpApp.js';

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
    throw new Error('Binding beyond localhost requires --allowed-hosts (DNS-rebinding protection). ');
  }
  const names = local ? ['localhost', '127.0.0.1', '[::1]', '::1', ...allowed] : allowed;
  const handler = createPublicHandler(buildDeps('http'), { allowedHosts: names });
  const httpServer = createHttpServer((req, res) => void handler(req, res));
  httpServer.listen(port, host, () => console.error(`sourcecheck-mcp ${VERSION} listening on http://${host}:${port}/mcp`));
  const stop = async () => {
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
