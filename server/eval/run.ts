/**
 * SourceCheck evaluation.
 *
 *   npm run eval            Replay recorded responses (offline, deterministic)
 *   npm run eval -- --live  Query the real APIs and re-record the fixtures
 *
 * Prints a confusion matrix and precision/recall for NOT_FOUND and MISMATCH.
 * Exits 1 if any real paper is marked NOT_FOUND (the hard target) or a fixture is missing.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadConfig } from '../src/config.js';
import { HttpClient } from '../src/net/http.js';
import { Limiter } from '../src/net/limiter.js';
import { recordingFetch, replayFetch } from '../src/net/fixtures.js';
import { verifyReferenceList, type Verdict } from '../src/tools/verifyReference.js';
import type { CitedReference } from '../src/match/score.js';

interface Item {
  id: string;
  category: 'real' | 'real_wrong' | 'retracted' | 'fabricated';
  expected: Verdict;
  reference: CitedReference;
  notes?: string;
}

const here = dirname(fileURLToPath(import.meta.url));
const live = process.argv.includes('--live');
const fixtures = join(here, 'fixtures');
const items: Item[] = readFileSync(join(here, 'references.jsonl'), 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((l) => JSON.parse(l) as Item);

const config = loadConfig();
const replay = !live;
const http = new HttpClient({
  userAgent: config.userAgent,
  fetchImpl: live ? recordingFetch(fixtures) : replayFetch(fixtures),
  limiter: replay ? new Limiter({}, { rate: 1000, concurrency: 50 }) : new Limiter(),
  sleep: replay ? async () => {} : undefined,
  // Replay must not depend on the machine's DNS.
  resolve: replay ? async () => ['93.184.216.34'] : undefined,
});

const started = Date.now();
const out = await verifyReferenceList({ http, config }, items.map((i) => i.reference), 'apa', { concurrency: live ? 3 : 8, itemTimeoutMs: 120_000 });
const secs = ((Date.now() - started) / 1000).toFixed(1);

const verdicts: Verdict[] = ['VERIFIED', 'MISMATCH', 'RETRACTED', 'NOT_FOUND', 'UNCHECKABLE'];
const matrix = new Map<string, number>();
let correct = 0;
const wrong: string[] = [];
let missingFixture = false;
items.forEach((it, i) => {
  const r = out.results[i]!;
  matrix.set(`${it.expected}|${r.verdict}`, (matrix.get(`${it.expected}|${r.verdict}`) ?? 0) + 1);
  if (r.verdict === it.expected) correct++;
  else {
    if (/No recorded response/.test(r.reason) || r.sources_checked.some((s) => /No recorded response/.test(s.detail ?? ''))) missingFixture = true;
    wrong.push(`  ${it.id.padEnd(9)} expected ${it.expected.padEnd(10)} got ${r.verdict.padEnd(11)} ${r.reason.slice(0, 160)}${r.matched ? `\n            matched: ${r.matched.title.slice(0, 80)} (${r.matched.year}) ${r.matched.record_url}` : ''}`);
  }
});

function pr(label: Verdict): { precision: number; recall: number; tp: number; fp: number; fn: number } {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  items.forEach((it, i) => {
    const got = out.results[i]!.verdict;
    if (got === label && it.expected === label) tp++;
    else if (got === label) fp++;
    else if (it.expected === label) fn++;
  });
  return { precision: tp + fp ? tp / (tp + fp) : 1, recall: tp + fn ? tp / (tp + fn) : 1, tp, fp, fn };
}

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
console.log(`SourceCheck evaluation: ${items.length} references (${live ? 'live APIs, fixtures re-recorded' : 'recorded fixtures'}), ${secs}s\n`);
console.log('Confusion matrix (rows = expected, columns = verdict)');
console.log(`${''.padEnd(12)}${verdicts.map((v) => v.slice(0, 10).padStart(12)).join('')}`);
for (const e of ['VERIFIED', 'MISMATCH', 'RETRACTED', 'NOT_FOUND'] as Verdict[]) {
  console.log(`${e.padEnd(12)}${verdicts.map((v) => String(matrix.get(`${e}|${v}`) ?? 0).padStart(12)).join('')}`);
}
console.log(`\nAccuracy: ${correct}/${items.length} (${pct(correct / items.length)})`);
for (const label of ['NOT_FOUND', 'MISMATCH', 'RETRACTED', 'VERIFIED'] as Verdict[]) {
  const m = pr(label);
  console.log(`${label.padEnd(10)} precision ${pct(m.precision).padStart(6)}  recall ${pct(m.recall).padStart(6)}  (tp ${m.tp}, fp ${m.fp}, fn ${m.fn})`);
}
const realNotFound = items.filter((it, i) => it.category !== 'fabricated' && out.results[i]!.verdict === 'NOT_FOUND');
console.log(`\nReal papers marked NOT_FOUND: ${realNotFound.length} (target 0)${realNotFound.length ? ' -> ' + realNotFound.map((x) => x.id).join(', ') : ''}`);
if (wrong.length) console.log(`\nMisclassified:\n${wrong.join('\n')}`);

if (missingFixture) {
  console.error('\nSome fixtures are missing. Run "npm run eval -- --live" to record them.');
  process.exit(1);
}
process.exit(realNotFound.length > 0 ? 1 : 0);
