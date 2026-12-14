import { readFile, realpath, stat } from 'node:fs/promises';
import { extname } from 'node:path';
import mammoth from 'mammoth';
import { htmlToText } from './html.js';
import { pdfToText } from './pdf.js';
import { stripControl } from './sanitize.js';
import { parseBibtex, type CslItem } from '../cite/format.js';

export const SUPPORTED_EXTENSIONS = ['.pdf', '.docx', '.md', '.markdown', '.txt', '.text', '.bib'] as const;
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_TEXT_CHARS = 300_000;

export interface ExtractedDocument {
  path: string;
  format: 'pdf' | 'docx' | 'markdown' | 'text' | 'bibtex';
  text: string;
  pages?: number;
  links: string[];
  bibEntries?: CslItem[];
  warnings: string[];
  truncated: boolean;
}

export class DocumentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DocumentError';
  }
}

const URL_RE = /\bhttps?:\/\/[^\s<>"'\])}]+[^\s<>"'\])}.,;:!?]/gi;

export function findUrls(text: string): string[] {
  return [...new Set(text.match(URL_RE) ?? [])];
}

/** Resolves and reads exactly one regular file the user named, within the size and type limits. */
export async function readUserFile(inputPath: string, allowed: readonly string[] = SUPPORTED_EXTENSIONS): Promise<{ path: string; ext: string; buf: Buffer }> {
  let path: string;
  try {
    path = await realpath(inputPath);
  } catch {
    throw new DocumentError(`File not found: ${inputPath}`);
  }
  const st = await stat(path);
  if (!st.isFile()) throw new DocumentError(`Not a regular file: ${inputPath}`);
  if (st.size > MAX_FILE_BYTES) {
    throw new DocumentError(`File is ${(st.size / 1048576).toFixed(1)} MB; the limit is ${MAX_FILE_BYTES / 1048576} MB.`);
  }
  const ext = extname(path).toLowerCase();
  if (!allowed.includes(ext)) {
    throw new DocumentError(`Unsupported file type "${ext || '(none)'}". Supported: ${allowed.join(', ')}.`);
  }
  return { path, ext, buf: await readFile(path) };
}

/** Reads exactly one local file the user named and returns its plain text. Never writes. */
export async function extractDocument(inputPath: string): Promise<ExtractedDocument> {
  const { path, ext, buf } = await readUserFile(inputPath);
  const warnings: string[] = [];
  let out: Omit<ExtractedDocument, 'truncated'>;

  if (ext === '.pdf') {
    if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new DocumentError('The file does not look like a PDF.');
    const pdf = await pdfToText(buf, { hyphens: 'keep' });
    out = { path, format: 'pdf', text: pdf.text, pages: pdf.pages, links: [...new Set([...pdf.links, ...findUrls(pdf.text)])], warnings: pdf.warnings };
  } else if (ext === '.docx') {
    if (buf.subarray(0, 2).toString('latin1') !== 'PK') throw new DocumentError('The file does not look like a .docx (Word) document.');
    const res = await mammoth.convertToHtml({ buffer: buf });
    for (const m of res.messages) if (m.type === 'error') warnings.push(`Word conversion: ${m.message}`);
    const text = htmlToText(res.value, { keepLinks: true });
    out = { path, format: 'docx', text, links: findUrls(text), warnings };
  } else if (ext === '.bib') {
    const text = buf.toString('utf8');
    let entries: CslItem[];
    try {
      entries = parseBibtex(text);
    } catch (err) {
      throw new DocumentError(`Could not parse BibTeX: ${(err as Error).message}`);
    }
    out = { path, format: 'bibtex', text, links: findUrls(text), bibEntries: entries, warnings };
  } else {
    const text = buf.toString('utf8');
    out = { path, format: ext === '.md' || ext === '.markdown' ? 'markdown' : 'text', text, links: findUrls(text), warnings };
  }

  let text = stripControl(out.text);
  let truncated = false;
  if (text.length > MAX_TEXT_CHARS) {
    text = text.slice(0, MAX_TEXT_CHARS);
    truncated = true;
    out.warnings.push(`Text was cut at ${MAX_TEXT_CHARS.toLocaleString('en-US')} characters; check the remainder separately.`);
  }
  if (!text.trim()) out.warnings.push('No text could be extracted from this file.');
  return { ...out, text, truncated };
}
