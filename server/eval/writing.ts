/** Rates at which analyze_writing flags each pattern on human and AI text (see eval/writing/README.md). */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { analyzeWriting } from '../src/tools/writing.js';

const dir = join(import.meta.dirname, 'writing');
for (const kind of ['human', 'ai'] as const) {
  const files = readdirSync(join(dir, kind)).filter((f) => f.endsWith('.txt')).sort();
  const counts = new Map<string, number>();
  let any = 0;
  let strongOrModerate = 0;
  for (const f of files) {
    const a = analyzeWriting(readFileSync(join(dir, kind, f), 'utf8'));
    const present = a.signals.filter((s) => s.present);
    if (present.length) any++;
    if (present.some((s) => s.strength !== 'weak')) strongOrModerate++;
    for (const s of present) counts.set(s.id, (counts.get(s.id) ?? 0) + 1);
  }
  const pct = (n: number) => `${n}/${files.length} (${Math.round((100 * n) / files.length)}%)`;
  console.log(`\n${kind === 'human' ? 'Human prose' : 'AI text'}: ${files.length} documents`);
  console.log(`  any pattern present:            ${pct(any)}`);
  console.log(`  strong or moderate pattern:     ${pct(strongOrModerate)}`);
  for (const [id, n] of [...counts].sort()) console.log(`    ${id.padEnd(24)} ${pct(n)}`);
}
