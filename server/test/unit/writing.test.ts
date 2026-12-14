import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyzeWriting } from '../../src/tools/writing.js';

const fixture = (f: string) => readFileSync(join(import.meta.dirname, '..', 'fixtures', 'writing', f), 'utf8');
const present = (t: string) => analyzeWriting(t).signals.filter((s) => s.present).map((s) => s.id);

describe('analyze_writing', () => {
  it('flags stock phrasing, transitions and chatbot leftovers in AI-style text', () => {
    const a = analyzeWriting(fixture('ai-style.txt'));
    expect(a.reliable).toBe(true);
    expect(present(fixture('ai-style.txt'))).toEqual(expect.arrayContaining(['chatbot_artifacts', 'stock_phrases', 'formulaic_transitions']));
    const art = a.signals.find((s) => s.id === 'chatbot_artifacts')!;
    expect(art.examples[0]!.paragraph).toBe(7);
    expect(a.passages_to_review.length).toBeGreaterThan(0);
  });
  it('flags nothing in varied human prose', () => {
    expect(present(fixture('human-style.txt'))).toEqual([]);
  });
  it('never reports a percentage or overall score', () => {
    const a = analyzeWriting(fixture('ai-style.txt'));
    expect(JSON.stringify(a)).not.toMatch(/"(score|probability|percent_ai|ai_likelihood)"/);
    expect(a.caveats.join(' ')).toMatch(/not proof/);
  });
  it('does not report style signals for short text', () => {
    const a = analyzeWriting('It is important to note that this plays a crucial role. Furthermore, we delve into the tapestry.');
    expect(a.reliable).toBe(false);
    expect(a.signals.filter((s) => s.present && s.id !== 'chatbot_artifacts')).toEqual([]);
    expect(a.caveats[0]).toMatch(/short/);
  });
  it('stops at the reference list', () => {
    const a = analyzeWriting(`${fixture('human-style.txt')}\n\nReferences\n\nSmith, J. (2020). Delve into the tapestry. Journal, 1, 1-2.`);
    expect(a.analyzed_until).toMatch(/References/);
    expect(a.signals.find((s) => s.id === 'stock_phrases')!.examples).toEqual([]);
  });
  it('finds mechanical issues', () => {
    const a = analyzeWriting('We analyzed the the data (see table 2.\n\nThe colour of the "sample was odd. The behavior was clear.');
    const types = a.mechanical_issues.map((i) => i.type);
    expect(types).toEqual(expect.arrayContaining(['repeated_word', 'unbalanced_brackets', 'unbalanced_quotes', 'mixed_spelling']));
    expect(a.mechanical_issues.find((i) => i.type === 'repeated_word')!.paragraph).toBe(1);
  });
  it('does not flag legitimate doubled words', () => {
    expect(analyzeWriting('I knew that that was wrong.').mechanical_issues).toEqual([]);
  });
});
