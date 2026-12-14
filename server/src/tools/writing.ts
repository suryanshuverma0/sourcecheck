/**
 * Local, deterministic writing analysis: measurable patterns that are common in AI-generated text,
 * and mechanical errors (repeated words, unbalanced brackets, mixed spelling). It never estimates
 * "how much is AI" — no tool can do that reliably — and every finding points to a paragraph.
 * No network access.
 */

export type Strength = 'strong' | 'moderate' | 'weak';

export interface Example {
  paragraph: number;
  excerpt: string;
  match?: string;
}

export interface Signal {
  id: string;
  label: string;
  strength: Strength;
  present: boolean;
  measure?: string;
  explanation: string;
  examples: Example[];
}

export interface MechanicalIssue {
  type: 'repeated_word' | 'unbalanced_brackets' | 'unbalanced_quotes' | 'mixed_spelling' | 'spacing';
  paragraph: number;
  excerpt: string;
  suggestion: string;
}

export interface WritingAnalysis {
  words: number;
  sentences: number;
  paragraphs: number;
  analyzed_until?: string;
  reliable: boolean;
  signals: Signal[];
  passages_to_review: Array<{ paragraph: number; signals: string[]; excerpt: string }>;
  mechanical_issues: MechanicalIssue[];
  caveats: string[];
}

// Leftovers from chatbot output pasted into a document: near-certain evidence when present.
const ARTIFACTS: RegExp[] = [
  /\bas an ai (language )?model\b/i,
  /\bas a large language model\b/i,
  /\bi (hope|trust) this (helps|essay|response)\b/i,
  /\b(certainly|sure|absolutely)[!,] here (is|are)\b/i,
  /\bhere(?:'s| is) (an?|the) (essay|article|summary|revised|rewritten|draft)\b/i,
  /\bregenerate response\b/i,
  /\bmy (knowledge|training) (cutoff|cut-off|data)\b/i,
  /\[(insert|your|add|citation needed|source)[^\]]{0,40}\]/i,
  /\bi cannot (browse|access) the internet\b/i,
  /\blet me know if you(?:'d| would)? (like|want|need)\b/i,
];

// Phrases strongly over-represented in LLM output compared with human writing of the same genre.
const STOCK_PHRASES: string[] = [
  'delve', 'delves', 'delving', 'tapestry', 'testament to', 'it is important to note', 'it is worth noting',
  'it\'s important to note', 'in today\'s fast-paced', 'in today\'s digital', 'in the ever-evolving', 'ever-evolving',
  'plays a crucial role', 'plays a pivotal role', 'plays a vital role', 'a crucial role', 'pivotal', 'navigate the complexities',
  'navigating the complexities', 'the complexities of', 'multifaceted', 'underscores', 'underscore the', 'the realm of',
  'in the realm', 'the landscape of', 'a rich tapestry', 'foster', 'fostering', 'leverage', 'leveraging', 'seamless',
  'seamlessly', 'holistic', 'embark', 'unlock the potential', 'unlocking the potential', 'harness the power',
  'harnessing the power', 'game-changer', 'paving the way', 'paves the way', 'shed light on', 'sheds light on',
  'a myriad of', 'myriad', 'intricate', 'intricacies', 'nuanced', 'robust', 'meticulous', 'meticulously', 'showcasing',
  'showcases', 'commendable', 'in conclusion', 'in summary', 'overall,', 'ultimately,', 'stands as', 'serves as a',
  'a key role', 'cannot be overstated', 'resonate', 'resonates', 'profound', 'transformative', 'bustling', 'vibrant',
];

const TRANSITIONS = /^(additionally|furthermore|moreover|in addition|however|overall|ultimately|consequently|thus|therefore|importantly|notably|similarly|conversely|nevertheless|subsequently|firstly|secondly|lastly|finally)\b/i;

const REFERENCE_HEADING = /^\s*(references|bibliography|works cited|sources|literature cited|reference list)\s*:?\s*$/i;

// US/UK pairs: a document using both forms is inconsistent.
const SPELLING_PAIRS: Array<[string, string]> = [
  ['color', 'colour'], ['behavior', 'behaviour'], ['organization', 'organisation'], ['analyze', 'analyse'],
  ['center', 'centre'], ['favor', 'favour'], ['labor', 'labour'], ['modeling', 'modelling'], ['realize', 'realise'],
  ['recognize', 'recognise'], ['program', 'programme'], ['defense', 'defence'], ['license', 'licence'],
  ['traveled', 'travelled'], ['emphasize', 'emphasise'], ['optimize', 'optimise'], ['summarize', 'summarise'],
  ['characterize', 'characterise'], ['honor', 'honour'], ['neighbor', 'neighbour'],
];

const MIN_WORDS = 150;

function words(s: string): string[] {
  return s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];
}

function splitSentences(p: string): string[] {
  return p
    .replace(/\b(e\.g|i\.e|et al|vs|cf|Dr|Mr|Ms|Mrs|Prof|Fig|No|Vol|pp|ed|eds)\./gi, '$1․')
    .split(/(?<=[.!?])["')\]]*\s+(?=[\p{Lu}"'(\[\d])/u)
    .map((x) => x.replace(/․/g, '.').trim())
    .filter((x) => words(x).length > 0);
}

function excerpt(s: string, around?: number, len = 160): string {
  if (s.length <= len) return s;
  const start = around === undefined ? 0 : Math.max(0, Math.min(s.length - len, around - Math.floor(len / 2)));
  return (start > 0 ? '…' : '') + s.slice(start, start + len).trim() + (start + len < s.length ? '…' : '');
}

function cv(xs: number[]): number {
  const n = xs.length;
  if (n < 2) return 0;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1));
  return mean ? sd / mean : 0;
}

const round = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

/** A heading: short, no sentence punctuation at the end. */
function isHeading(p: string): boolean {
  return words(p).length <= 10 && !/[.!?:;,"”)]$/.test(p.trim());
}

export function analyzeWriting(input: string): WritingAnalysis {
  const raw = input.replace(/\r\n?/g, '\n');
  const allParas = raw.split(/\n\s*\n|\n(?=\s*[-*•]\s)/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);

  // Analyse the body only: stop at the reference list.
  let analyzedUntil: string | undefined;
  const paras: Array<{ n: number; text: string }> = [];
  for (let i = 0; i < allParas.length; i++) {
    const p = allParas[i]!;
    if (REFERENCE_HEADING.test(p)) {
      analyzedUntil = `Stopped at the "${p.trim()}" heading (paragraph ${i + 1}); the reference list is not analysed.`;
      break;
    }
    paras.push({ n: i + 1, text: p });
  }
  const body = paras.filter((p) => !isHeading(p.text));
  const sentenceList = body.flatMap((p) => splitSentences(p.text).map((s) => ({ p: p.n, s })));
  const wordCount = body.reduce((a, p) => a + words(p.text).length, 0);
  const reliable = wordCount >= MIN_WORDS && sentenceList.length >= 8;
  const per1k = (n: number) => (wordCount ? (n * 1000) / wordCount : 0);
  const signals: Signal[] = [];
  const hits = new Map<number, Set<string>>();
  const mark = (p: number, id: string) => (hits.get(p) ?? hits.set(p, new Set()).get(p)!).add(id);

  // 1. Chatbot artifacts.
  const artifactEx: Example[] = [];
  for (const p of paras) {
    for (const re of ARTIFACTS) {
      const m = re.exec(p.text);
      if (m) {
        artifactEx.push({ paragraph: p.n, excerpt: excerpt(p.text, m.index), match: m[0] });
        mark(p.n, 'chatbot_artifacts');
      }
    }
  }
  signals.push({
    id: 'chatbot_artifacts',
    label: 'Chatbot leftovers',
    strength: 'strong',
    present: artifactEx.length > 0,
    measure: `${artifactEx.length} found`,
    explanation:
      'Phrases that chatbots write to the person chatting with them ("As an AI language model", "I hope this helps", "[Insert source]"). When present, they show that chatbot output was pasted in without editing.',
    examples: artifactEx.slice(0, 8),
  });

  // 2. Stock AI phrasing.
  const phraseEx: Example[] = [];
  const phraseCounts = new Map<string, number>();
  for (const p of body) {
    const lower = p.text.toLowerCase();
    for (const ph of STOCK_PHRASES) {
      const re = new RegExp(`(^|[^\\p{L}])${ph.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}])`, 'gu');
      let m: RegExpExecArray | null;
      while ((m = re.exec(lower))) {
        phraseCounts.set(ph, (phraseCounts.get(ph) ?? 0) + 1);
        if (phraseEx.length < 12) phraseEx.push({ paragraph: p.n, excerpt: excerpt(p.text, m.index), match: ph.replace(/,$/, '') });
        mark(p.n, 'stock_phrases');
      }
    }
  }
  const phraseTotal = [...phraseCounts.values()].reduce((a, b) => a + b, 0);
  const phraseRate = per1k(phraseTotal);
  signals.push({
    id: 'stock_phrases',
    label: 'Stock AI phrasing',
    strength: 'moderate',
    present: reliable && phraseRate >= 6 && phraseCounts.size >= 3,
    measure: `${phraseTotal} occurrences of ${phraseCounts.size} phrases (${round(phraseRate, 1)} per 1,000 words; flagged at 6 or more)`,
    explanation:
      'Words and phrases that AI models use far more often than people do ("delve", "tapestry", "plays a crucial role", "it is important to note"). People use them too, so a few mean little; a high density across the text is a pattern worth a look.',
    examples: phraseEx,
  });

  // 3. Uniform sentence length ("low burstiness").
  const lens = sentenceList.map((x) => words(x.s).length);
  const sentCv = cv(lens);
  signals.push({
    id: 'uniform_sentences',
    label: 'Uniform sentence length',
    strength: 'weak',
    present: reliable && sentenceList.length >= 15 && sentCv < 0.35,
    measure: `sentence-length variation ${round(sentCv)} over ${sentenceList.length} sentences (flagged below 0.35; human prose is usually higher)`,
    explanation:
      'People mix short and long sentences; AI text tends to keep them similar in length. Formal, technical and non-native writing can also be uniform, so this signal is weak on its own.',
    examples: [],
  });

  // 4. Formulaic transitions opening sentences.
  const transEx: Example[] = [];
  let transCount = 0;
  for (const x of sentenceList) {
    const m = TRANSITIONS.exec(x.s);
    if (m) {
      transCount++;
      mark(x.p, 'formulaic_transitions');
      if (transEx.length < 8) transEx.push({ paragraph: x.p, excerpt: excerpt(x.s), match: m[0] });
    }
  }
  const transShare = sentenceList.length ? transCount / sentenceList.length : 0;
  signals.push({
    id: 'formulaic_transitions',
    label: 'Sentences opening with stock transitions',
    strength: 'weak',
    present: reliable && transShare >= 0.2 && transCount >= 4,
    measure: `${transCount} of ${sentenceList.length} sentences (${Math.round(transShare * 100)}%; flagged at 20% or more)`,
    explanation:
      'Many sentences starting with "Additionally", "Furthermore", "Moreover", "Overall" is typical of AI text and of some formal writing.',
    examples: transEx,
  });

  // 5. Uniform paragraphs.
  const paraLens = body.map((p) => words(p.text).length).filter((n) => n >= 20);
  const paraCv = cv(paraLens);
  signals.push({
    id: 'uniform_paragraphs',
    label: 'Uniform paragraph length',
    strength: 'weak',
    present: reliable && paraLens.length >= 5 && paraCv < 0.12,
    measure: paraLens.length >= 2 ? `paragraph-length variation ${round(paraCv)} over ${paraLens.length} paragraphs (flagged below 0.12)` : 'too few paragraphs to measure',
    explanation: 'AI text often has paragraphs of nearly identical length and shape. Weak on its own: templates and word limits do the same.',
    examples: [],
  });

  // 6. Rule-of-three lists ("X, Y, and Z").
  const tripleRe = /\b[\p{L}-]+(?: [\p{L}-]+)?, [\p{L}-]+(?: [\p{L}-]+)?,? and [\p{L}-]+/gu;
  let triples = 0;
  const tripleEx: Example[] = [];
  for (const x of sentenceList) {
    const n = x.s.match(tripleRe)?.length ?? 0;
    if (n) {
      triples += n;
      if (tripleEx.length < 5) tripleEx.push({ paragraph: x.p, excerpt: excerpt(x.s) });
    }
  }
  const tripleShare = sentenceList.length ? triples / sentenceList.length : 0;
  signals.push({
    id: 'triplets',
    label: 'Frequent three-item lists',
    strength: 'weak',
    present: reliable && tripleShare >= 0.3 && triples >= 5,
    measure: `${triples} three-item lists in ${sentenceList.length} sentences (flagged at 0.3 per sentence)`,
    explanation: 'AI text leans heavily on lists of three ("efficient, scalable, and secure"). Common in persuasive human writing too.',
    examples: tripleShare >= 0.3 ? tripleEx : [],
  });

  // Passages where several signals cluster.
  const passages = [...hits.entries()]
    .filter(([, ids]) => ids.size >= 2 || ids.has('chatbot_artifacts'))
    .sort((a, b) => b[1].size - a[1].size || a[0] - b[0])
    .slice(0, 8)
    .map(([n, ids]) => ({ paragraph: n, signals: [...ids], excerpt: excerpt(allParas[n - 1] ?? '', undefined, 240) }));

  // Mechanical issues (whole body, deterministic).
  const issues: MechanicalIssue[] = [];
  for (const p of paras) {
    const rep = /\b(\p{L}+)\s+\1\b/giu;
    let m: RegExpExecArray | null;
    while ((m = rep.exec(p.text))) {
      const w = m[1]!.toLowerCase();
      if (['that', 'had', 'is', 'very', 'bye', 'no', 'so', 'ha'].includes(w)) continue;
      issues.push({ type: 'repeated_word', paragraph: p.n, excerpt: excerpt(p.text, m.index, 80), suggestion: `Remove the repeated "${m[1]}".` });
    }
    const count = (re: RegExp) => p.text.match(re)?.length ?? 0;
    if (count(/\(/g) !== count(/\)/g)) issues.push({ type: 'unbalanced_brackets', paragraph: p.n, excerpt: excerpt(p.text, p.text.search(/[()]/), 80), suggestion: 'An opening or closing bracket is missing.' });
    if (count(/“/g) !== count(/”/g) || count(/"/g) % 2 === 1) issues.push({ type: 'unbalanced_quotes', paragraph: p.n, excerpt: excerpt(p.text, p.text.search(/["“”]/), 80), suggestion: 'A quotation mark is missing.' });
    const sp = / {2,}(?=\S)|\s+[,.;:](?!\d)/.exec(p.text);
    if (sp) issues.push({ type: 'spacing', paragraph: p.n, excerpt: excerpt(p.text, sp.index, 60), suggestion: 'Remove the extra space.' });
  }
  const allText = body.map((p) => p.text).join(' ').toLowerCase();
  const usedUs: string[] = [];
  const usedUk: string[] = [];
  for (const [us, uk] of SPELLING_PAIRS) {
    if (new RegExp(`\\b${us}`).test(allText)) usedUs.push(us);
    if (new RegExp(`\\b${uk}`).test(allText)) usedUk.push(uk);
  }
  if (usedUs.length && usedUk.length) {
    issues.push({
      type: 'mixed_spelling',
      paragraph: 0,
      excerpt: `US: ${usedUs.join(', ')} · UK: ${usedUk.join(', ')}`,
      suggestion: 'The document mixes US and UK spelling. Pick one and apply it throughout.',
    });
  }

  const caveats = [
    'These are patterns, not proof. No tool can reliably tell whether text was written by AI, and detectors (including commercial ones) produce false positives — especially for non-native English writers, formal or technical writing, and text edited with grammar tools.',
    'Finding no patterns does not mean a person wrote the text: current AI models often write without them. In SourceCheck\'s own test (eval/writing), 7 of 8 essays from a current model showed no pattern at all.',
    'Never treat these signals as grounds for an accusation. The strongest evidence is concrete: chatbot leftovers, and references or quotes that cannot be verified.',
  ];
  if (!reliable) caveats.unshift(`The text is short (${wordCount} words, ${sentenceList.length} sentences); style signals need at least ${MIN_WORDS} words and are not reported as present.`);

  return {
    words: wordCount,
    sentences: sentenceList.length,
    paragraphs: body.length,
    analyzed_until: analyzedUntil,
    reliable,
    signals,
    passages_to_review: passages,
    mechanical_issues: issues.slice(0, 60),
    caveats,
  };
}
