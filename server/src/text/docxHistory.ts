/**
 * Writing-process evidence from a .docx file's own records. Microsoft Word tags text with the ID of
 * the editing session (save) in which it was typed or pasted ("rsid"), lists every session in
 * settings.xml, and keeps the total editing time in docProps/app.xml. From these we can show how the
 * surviving text was built up: over many sessions, or mostly in one. This is evidence about the
 * file's history, not about who wrote the words, and it is reported as observations, never a verdict.
 */
import JSZip from 'jszip';
import { decodeEntities } from '../match/normalize.js';
import { cleanField } from './sanitize.js';

export interface SessionShare {
  rank: number;
  session: string;
  order_in_file?: number;
  words: number;
  share: number;
  paragraphs: string;
  first_words: string;
}

export interface DocxHistory {
  history_available: boolean;
  generator?: string;
  metadata: {
    application?: string;
    created?: string;
    modified?: string;
    revision_number?: number;
    total_editing_minutes?: number;
    created_by?: string;
    last_modified_by?: string;
    words_in_properties?: number;
  };
  sessions: {
    recorded_in_file: number;
    with_surviving_text: number;
    largest_share: number;
    top: SessionShare[];
  };
  single_session_blocks: Array<{ session: string; paragraphs: string; words: number; first_words: string }>;
  tracked_changes: { insertions: number; deletions: number; authors: number };
  comments: number;
  words_counted: number;
  words_per_editing_minute?: number;
  observations: string[];
  caveats: string[];
}

const attr = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];
const xmlText = (s: string | undefined) => (s === undefined ? undefined : cleanField(decodeEntities(s), 200) || undefined);
const tagValue = (xml: string | undefined, tag: string) => xmlText(xml && new RegExp(`<${tag}(?:\\s[^>]*)?>([^<]*)</${tag}>`).exec(xml)?.[1]);
const countWords = (s: string) => s.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const range = (a: number, b: number) => (a === b ? `¶${a}` : `¶${a}–${b}`);

function runText(run: string): string {
  if (/<w:delText\b/.test(run) && !/<w:t\b/.test(run)) return '';
  let out = '';
  for (const m of run.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr)\b[^>]*\/>/g)) out += m[1] !== undefined ? decodeEntities(m[1]) : ' ';
  return out;
}

export async function analyzeDocxHistory(buf: Uint8Array): Promise<DocxHistory> {
  const zip = await JSZip.loadAsync(buf);
  const read = async (p: string) => (await zip.file(p)?.async('string')) ?? undefined;
  const [doc, settings, core, app, comments] = await Promise.all([
    read('word/document.xml'),
    read('word/settings.xml'),
    read('docProps/core.xml'),
    read('docProps/app.xml'),
    read('word/comments.xml'),
  ]);
  if (!doc) throw new Error('This file has no word/document.xml; it is not a Word document.');

  const application = tagValue(app, 'Application');
  const appVersion = tagValue(app, 'AppVersion');
  const totalTime = Number(tagValue(app, 'TotalTime'));
  const metadata: DocxHistory['metadata'] = {
    application: application ? `${application}${appVersion ? ` ${appVersion}` : ''}` : undefined,
    created: tagValue(core, 'dcterms:created'),
    modified: tagValue(core, 'dcterms:modified'),
    revision_number: Number(tagValue(core, 'cp:revision')) || undefined,
    total_editing_minutes: Number.isFinite(totalTime) && app && /<TotalTime>/.test(app) ? totalTime : undefined,
    created_by: tagValue(core, 'dc:creator'),
    last_modified_by: tagValue(core, 'cp:lastModifiedBy'),
    words_in_properties: Number(tagValue(app, 'Words')) || undefined,
  };

  // Sessions listed in settings.xml, in the order Word recorded them.
  const listed: string[] = [];
  for (const m of (settings ?? '').matchAll(/<w:rsid(?:Root)?\s[^>]*w:val="([0-9A-Fa-f]{8})"/g)) {
    const id = m[1]!.toUpperCase();
    if (!listed.includes(id)) listed.push(id);
  }
  const order = new Map(listed.map((id, i) => [id, i + 1]));

  // Words of surviving text per session, by paragraph.
  const perSession = new Map<string, { words: number; first: number; last: number; firstText: string }>();
  const paraSessions: Array<{ n: number; dominant?: string; words: number; text: string }> = [];
  let n = 0;
  let total = 0;
  for (const p of doc.matchAll(/<w:p\b([^>]*)>([\s\S]*?)<\/w:p>/g)) {
    const pRsid = attr(p[1]!, 'w:rsidR')?.toUpperCase();
    const counts = new Map<string, number>();
    let text = '';
    for (const r of p[2]!.matchAll(/<w:r\b([^>]*)>([\s\S]*?)<\/w:r>/g)) {
      const t = runText(r[2]!);
      if (!t.trim()) continue;
      text += t;
      const id = (attr(r[1]!, 'w:rsidR') ?? pRsid ?? 'unknown').toUpperCase();
      counts.set(id, (counts.get(id) ?? 0) + countWords(t));
    }
    const words = countWords(text);
    if (!words) continue;
    n++;
    total += words;
    let dominant: string | undefined;
    let best = 0;
    for (const [id, w] of counts) {
      const s = perSession.get(id) ?? { words: 0, first: n, last: n, firstText: cleanField(text, 90) };
      s.words += w;
      s.last = n;
      perSession.set(id, s);
      if (w > best) (best = w), (dominant = id);
    }
    paraSessions.push({ n, dominant: best / words >= 0.9 ? dominant : undefined, words, text });
  }

  const known = [...perSession.entries()].filter(([id]) => id !== 'UNKNOWN');
  const historyAvailable = listed.length > 0 && known.length > 0;
  const sorted = known.sort((a, b) => b[1].words - a[1].words);
  const top: SessionShare[] = sorted.slice(0, 10).map(([id, s], i) => ({
    rank: i + 1,
    session: id,
    order_in_file: order.get(id),
    words: s.words,
    share: total ? Math.round((s.words / total) * 1000) / 1000 : 0,
    paragraphs: range(s.first, s.last),
    first_words: s.firstText,
  }));
  const largestShare = top[0]?.share ?? 0;

  // Runs of consecutive paragraphs (150+ words) whose text all came from one session.
  const blocks: DocxHistory['single_session_blocks'] = [];
  for (let i = 0; i < paraSessions.length; ) {
    const id = paraSessions[i]!.dominant;
    let j = i;
    let words = 0;
    while (j < paraSessions.length && id && paraSessions[j]!.dominant === id) words += paraSessions[j++]!.words;
    if (id && words >= 150) blocks.push({ session: id, paragraphs: range(paraSessions[i]!.n, paraSessions[j - 1]!.n), words, first_words: cleanField(paraSessions[i]!.text, 90) });
    i = j > i ? j : i + 1;
  }

  const ins = doc.match(/<w:ins\b/g)?.length ?? 0;
  const del = doc.match(/<w:del\b/g)?.length ?? 0;
  const authors = new Set([...doc.matchAll(/<w:(?:ins|del)\b[^>]*w:author="([^"]*)"/g)].map((m) => m[1]));
  const commentCount = comments?.match(/<w:comment\b/g)?.length ?? 0;
  const wpm = metadata.total_editing_minutes ? Math.round(total / Math.max(1, metadata.total_editing_minutes)) : undefined;

  let generator: string | undefined;
  if (/microsoft/i.test(application ?? '')) generator = 'Microsoft Word';
  else if (/libreoffice|openoffice/i.test(application ?? '')) generator = 'LibreOffice';
  else if (!app && !listed.length) generator = 'unknown (no application recorded; Google Docs and many converters write files like this)';
  else generator = application ?? 'unknown';

  const observations: string[] = [];
  if (!historyAvailable) {
    observations.push(
      generator === 'Microsoft Word'
        ? 'Word recorded no editing sessions for this text, so its writing history cannot be read from the file.'
        : `This file was not saved by Microsoft Word (${generator}), so it carries no record of editing sessions. Version history in the original app (for example Google Docs → File → Version history) is the place to look instead.`,
    );
  } else {
    observations.push(`Word recorded ${listed.length} editing session(s) for this file; the surviving text was added in ${known.length} of them.`);
    observations.push(
      largestShare >= 0.8
        ? `${pct(largestShare)} of the text was added in a single editing session (${top[0]!.paragraphs}).`
        : `The largest single session added ${pct(largestShare)} of the text; the rest was added across ${known.length - 1} other session(s).`,
    );
    if (blocks.length) observations.push(`${blocks.length} stretch(es) of 150+ words came entirely from one session, the largest ${Math.max(...blocks.map((b) => b.words))} words (${blocks.sort((a, b) => b.words - a.words)[0]!.paragraphs}).`);
  }
  if (metadata.total_editing_minutes !== undefined) {
    observations.push(
      `Word recorded ${metadata.total_editing_minutes} minute(s) of editing time for ${total} words${wpm !== undefined ? ` (${wpm} words per editing minute)` : ''}.` +
        (wpm !== undefined && wpm > 60 ? ' That is faster than text can be composed by typing, so most of it was pasted in or written elsewhere first (which includes drafting in another app or file).' : ''),
    );
  }
  if (ins || del) observations.push(`The file contains ${ins} tracked insertion(s) and ${del} tracked deletion(s) by ${authors.size} author(s).`);
  if (metadata.created_by && metadata.last_modified_by && metadata.created_by !== metadata.last_modified_by) {
    observations.push('The file was created and last saved under different user names (shown in metadata).');
  }

  const caveats = [
    'This describes how the file was built, not who wrote the words. Writing in another app, in a different file, or in an online editor and then pasting the text in produces the same pattern as pasting AI output.',
    'Copying text into a fresh file, "Save As" to a new document, or converting the file can erase earlier sessions. Saving from other apps (Google Docs, LibreOffice, Pages) records no sessions at all.',
    'Session IDs are not strictly chronological, and file metadata can be edited. Treat this as supporting evidence alongside drafts, notes and version history — never as proof on its own.',
  ];

  return {
    history_available: historyAvailable,
    generator,
    metadata,
    sessions: { recorded_in_file: listed.length, with_surviving_text: known.length, largest_share: largestShare, top },
    single_session_blocks: blocks.slice(0, 8),
    tracked_changes: { insertions: ins, deletions: del, authors: authors.size },
    comments: commentCount,
    words_counted: total,
    words_per_editing_minute: wpm,
    observations,
    caveats,
  };
}
