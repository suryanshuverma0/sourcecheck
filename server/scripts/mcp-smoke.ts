import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { spawn } from 'node:child_process';

async function exercise(client: Client, label: string) {
  const tools = await client.listTools();
  console.log(`[${label}] tools:`, tools.tools.map((t) => `${t.name}${t.annotations?.readOnlyHint ? '(ro)' : ''}`).join(', '));
  const r = await client.callTool({ name: 'check_retraction', arguments: { doi: 'https://doi.org/10.1016/S0140-6736(97)11096-0' } });
  console.log(`[${label}] check_retraction ->`, (r.structuredContent as any)?.verdict, (r.content as any)[0].text.split('\n')[1]);
  const bad = await client.callTool({ name: 'check_retraction', arguments: { doi: 'not a doi' } }).catch((e) => ({ err: e.message }));
  console.log(`[${label}] invalid doi ->`, (bad as any).structuredContent?.verdict ?? (bad as any).err);
}

const stdio = new Client({ name: 'smoke', version: '0' });
await stdio.connect(new StdioClientTransport({ command: 'node', args: ['dist/index.js'], env: { ...process.env, SOURCECHECK_CACHE: 'false' } as Record<string, string> }));
await exercise(stdio, 'stdio');
const doc = await stdio.callTool({ name: 'extract_document', arguments: { path: '/etc/passwd' } });
console.log('[stdio] extract /etc/passwd ->', (doc.structuredContent as any).error);
await stdio.close();

const proc = spawn('node', ['dist/index.js', '--transport', 'http', '--port', '3399'], { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, SOURCECHECK_CACHE: 'false' } });
await new Promise((r) => proc.stderr.once('data', r));
const http = new Client({ name: 'smoke', version: '0' });
await http.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:3399/mcp')));
await exercise(http, 'http');
await http.close();
const rebinding = await fetch('http://127.0.0.1:3399/mcp', { method: 'POST', headers: { host: 'evil.example', 'content-type': 'application/json' }, body: '{}' });
const origin = await fetch('http://127.0.0.1:3399/mcp', { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{}' });
console.log('[http] bad Host ->', rebinding.status, '| bad Origin ->', origin.status);
proc.kill();
