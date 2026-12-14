import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const root = join(import.meta.dirname, '..', '..');
const evalItems = readFileSync(join(root, 'eval', 'references.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const ref = (id: string) => evalItems.find((x: { id: string }) => x.id === id).reference;

let client: Client;

beforeAll(async () => {
  execFileSync('npx', ['tsc', '-p', 'tsconfig.json'], { cwd: root });
  client = new Client({ name: 'contract-test', version: '0' });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [join(root, 'dist', 'index.js')],
      env: {
        PATH: process.env.PATH ?? '',
        SOURCECHECK_FIXTURES: 'replay',
        SOURCECHECK_FIXTURES_DIR: join(root, 'eval', 'fixtures'),
      },
      stderr: 'ignore',
    }),
  );
}, 120_000);

afterAll(async () => {
  await client?.close();
});

describe('MCP contract (stdio, recorded responses)', () => {
  it('lists nine read-only tools with output schemas', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(
      ['analyze_writing', 'check_claim', 'check_retraction', 'check_url', 'extract_document', 'find_quote', 'verify_reference', 'verify_reference_list', 'writing_history'].sort(),
    );
    for (const t of tools) {
      expect(t.annotations?.readOnlyHint).toBe(true);
      expect(t.annotations?.destructiveHint).toBe(false);
      expect(t.outputSchema).toBeTruthy();
      expect(t.description!.length).toBeLessThan(600);
    }
  });

  it('verify_reference returns structured content that cites the record', async () => {
    const r = await client.callTool({ name: 'verify_reference', arguments: { reference: ref('real-01') } });
    const out = r.structuredContent as { verdict: string; matched: { record_url: string } };
    expect(out.verdict).toBe('VERIFIED');
    expect(out.matched.record_url).toBe('https://doi.org/10.1038/nature14539');
    const text = (r.content as Array<{ text: string }>)[0]!.text;
    expect(text.startsWith('Data retrieved from external sources')).toBe(true);
  });

  it('verify_reference_list summarizes a batch', async () => {
    const r = await client.callTool({
      name: 'verify_reference_list',
      arguments: { references: [ref('real-01'), ref('wrong-01'), ref('retr-01'), ref('fake-01')] },
    });
    const out = r.structuredContent as { summary: Record<string, number>; results: Array<{ verdict: string }> };
    expect(out.results.map((x) => x.verdict)).toEqual(['VERIFIED', 'MISMATCH', 'RETRACTED', 'NOT_FOUND']);
    expect(out.summary).toMatchObject({ checked: 4, VERIFIED: 1, MISMATCH: 1, RETRACTED: 1, NOT_FOUND: 1 });
  });

  it('rejects invalid input with a validation error', async () => {
    const r = await client.callTool({ name: 'verify_reference', arguments: { reference: { raw: '' } } }).catch((e: Error) => ({ isError: true, message: e.message }));
    expect((r as { isError?: boolean }).isError).toBe(true);
  });

  it('extract_document reads a local text file and reports links', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sc-'));
    const file = join(dir, 'doc.md');
    writeFileSync(file, '# Essay\nSee https://example.org/report for details.\n\n## References\nLeCun Y. Deep learning. Nature. 2015.');
    const r = await client.callTool({ name: 'extract_document', arguments: { path: file } });
    const out = r.structuredContent as { ok: boolean; format: string; links: string[]; next_offset?: number };
    expect(out).toMatchObject({ ok: true, format: 'markdown', links: ['https://example.org/report'] });
    expect(out.next_offset).toBeUndefined();
    const text = (r.content as Array<{ text: string }>)[0]!.text;
    expect(text).toContain('Deep learning');
    expect(JSON.stringify(out)).not.toContain('Deep learning');
  });

  it('extract_document returns long documents in parts', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sc-'));
    const file = join(dir, 'long.txt');
    const para = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor. '.repeat(10);
    writeFileSync(file, Array.from({ length: 120 }, (_, i) => `${i} ${para}`).join('\n\n') + '\n\nTHE END');
    let offset: number | undefined = 0;
    let all = '';
    let calls = 0;
    while (offset !== undefined && calls < 5) {
      const r = await client.callTool({ name: 'extract_document', arguments: { path: file, offset } });
      const text = (r.content as Array<{ text: string }>)[0]!.text;
      all += text.slice(text.indexOf('\n\n') + 2);
      offset = (r.structuredContent as { next_offset?: number }).next_offset;
      calls++;
    }
    expect(calls).toBe(2);
    expect(all).toContain('THE END');
    expect(all).toContain('119 Lorem');
  });

  it('extract_document refuses unsupported files without throwing', async () => {
    const r = await client.callTool({ name: 'extract_document', arguments: { path: '/etc/hostname' } });
    expect(r.isError).toBe(true);
    expect((r.structuredContent as { error: string }).error).toMatch(/Unsupported file type|File not found/);
  });
});
