import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPublicHandler } from '../../src/httpApp.js';
import { stubDeps } from '../helpers.js';

let server: Server;
let base: string;
const init = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } };
const mcpHeaders = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };

beforeAll(async () => {
  const handler = createPublicHandler(stubDeps(() => ({ status: 404, body: '' })), { allowedHosts: ['localhost', '127.0.0.1'], perClientPerMinute: 5, maxBodyBytes: 10_000 });
  server = createServer((req, res) => void handler(req, res));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

describe('public HTTP endpoint', () => {
  it('serves an info page and health check', async () => {
    expect(await (await fetch(`${base}/`)).text()).toMatch(/MCP endpoint: \/mcp/);
    expect(await (await fetch(`${base}/health`)).text()).toBe('ok\n');
    expect((await fetch(`${base}/other`)).status).toBe(404);
  });
  it('answers MCP initialize and lists the remote tool set', async () => {
    const r = await fetch(`${base}/mcp`, { method: 'POST', headers: { ...mcpHeaders, 'x-forwarded-for': '10.0.0.1' }, body: JSON.stringify(init) });
    expect(r.status).toBe(200);
    expect(await r.text()).toMatch(/sourcecheck/);
    const t = await fetch(`${base}/mcp`, { method: 'POST', headers: { ...mcpHeaders, 'x-forwarded-for': '10.0.0.1' }, body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }) });
    const body = await t.text();
    expect(body).toMatch(/check_claim/);
    expect(body).not.toMatch(/extract_document|writing_history/);
  });
  it('rejects a foreign Host header', async () => {
    const status = await new Promise<number>((resolve, reject) => {
      const req = request(`${base}/mcp`, { method: 'POST', headers: { ...mcpHeaders, host: 'evil.example' } }, (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      });
      req.on('error', reject);
      req.end(JSON.stringify(init));
    });
    expect(status).toBeGreaterThanOrEqual(400);
  });
  it('rejects oversized requests', async () => {
    const r = await fetch(`${base}/mcp`, { method: 'POST', headers: { ...mcpHeaders, 'x-forwarded-for': '10.0.0.2' }, body: 'x'.repeat(20_000) });
    expect(r.status).toBe(413);
  });
  it('rate-limits each client separately', async () => {
    const call = (ip: string) => fetch(`${base}/mcp`, { method: 'POST', headers: { ...mcpHeaders, 'x-forwarded-for': ip }, body: JSON.stringify(init) }).then((r) => r.status);
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push(await call('10.0.0.3'));
    expect(statuses.slice(0, 5).every((s) => s === 200)).toBe(true);
    expect(statuses[5]).toBe(429);
    expect(await call('10.0.0.4')).toBe(200);
  });
});
