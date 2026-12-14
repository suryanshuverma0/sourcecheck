import { extractLinks, extractTextItems, getDocumentProxy } from 'unpdf';

export interface TextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  hasEOL?: boolean;
}

interface Line {
  y: number;
  items: TextItem[];
}

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

function groupLines(items: TextItem[]): Line[] {
  const tol = Math.max(1.5, median(items.map((i) => i.fontSize || i.height || 10)) * 0.45);
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: Line[] = [];
  for (const it of sorted) {
    const line = lines.find((l) => Math.abs(l.y - it.y) <= tol);
    if (line) line.items.push(it);
    else lines.push({ y: it.y, items: [it] });
  }
  for (const l of lines) l.items.sort((a, b) => a.x - b.x);
  return lines.sort((a, b) => b.y - a.y);
}

function lineText(l: Line): string {
  let out = '';
  let prevEnd: number | undefined;
  for (const it of l.items) {
    if (prevEnd !== undefined) {
      const gap = it.x - prevEnd;
      if (gap > (it.fontSize || 10) * 0.15 && !out.endsWith(' ') && !it.str.startsWith(' ')) out += ' ';
    }
    out += it.str;
    prevEnd = it.x + it.width;
  }
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Finds a vertical gutter between two text columns: an empty band in the middle 30–70% of the
 * text area that many lines have text on both sides of. Returns its x centre, or undefined.
 */
export function findGutter(items: TextItem[]): number | undefined {
  const textItems = items.filter((i) => i.str.trim() && i.width > 0);
  if (textItems.length < 20) return undefined;
  const minX = Math.min(...textItems.map((i) => i.x));
  const maxX = Math.max(...textItems.map((i) => i.x + i.width));
  const width = maxX - minX;
  if (width < 200) return undefined;
  const BIN = 2;
  const bins = new Array(Math.ceil(width / BIN) + 1).fill(0) as number[];
  for (const it of textItems) {
    const a = Math.floor((it.x - minX) / BIN);
    const b = Math.floor((it.x + it.width - minX) / BIN);
    for (let k = a; k <= b && k < bins.length; k++) bins[k]!++;
  }
  const lo = Math.floor(bins.length * 0.3);
  const hi = Math.ceil(bins.length * 0.7);
  const allowed = Math.max(1, Math.floor(textItems.length * 0.03));
  let best: { start: number; end: number } | undefined;
  let runStart = -1;
  for (let k = lo; k <= hi; k++) {
    const empty = k < hi && bins[k]! <= allowed;
    if (empty && runStart < 0) runStart = k;
    if (!empty && runStart >= 0) {
      if (!best || k - runStart > best.end - best.start) best = { start: runStart, end: k };
      runStart = -1;
    }
  }
  if (!best || (best.end - best.start) * BIN < 6) return undefined;
  const gx = minX + ((best.start + best.end) / 2) * BIN;
  // Both sides must carry text on several lines (a last column may be short).
  const left = textItems.filter((i) => i.x + i.width <= gx);
  const right = textItems.filter((i) => i.x >= gx);
  const chars = (xs: TextItem[]) => xs.reduce((a, i) => a + i.str.length, 0);
  const lines = (xs: TextItem[]) => new Set(xs.map((i) => Math.round(i.y))).size;
  const total = chars(left) + chars(right);
  if (total === 0 || chars(left) / total < 0.02 || chars(right) / total < 0.02) return undefined;
  if (lines(left) < 3 || lines(right) < 3) return undefined;
  return gx;
}

/** Orders one page's text items in reading order, handling a two-column layout. */
export function orderPage(items: TextItem[]): string {
  const usable = items.filter((i) => i.str.length > 0);
  if (usable.length === 0) return '';
  const gutter = findGutter(usable);
  const lines = groupLines(usable);
  if (gutter === undefined) return lines.map(lineText).filter(Boolean).join('\n');

  const out: string[] = [];
  let left: Line[] = [];
  let right: Line[] = [];
  const flush = () => {
    out.push(...left.map(lineText), ...right.map(lineText));
    left = [];
    right = [];
  };
  for (const l of lines) {
    const spans = l.items.some((i) => i.str.trim() && i.x < gutter - 1 && i.x + i.width > gutter + 1);
    if (spans) {
      flush();
      out.push(lineText(l));
      continue;
    }
    const li = l.items.filter((i) => i.x + i.width / 2 < gutter);
    const ri = l.items.filter((i) => i.x + i.width / 2 >= gutter);
    if (li.length) left.push({ y: l.y, items: li });
    if (ri.length) right.push({ y: l.y, items: ri });
  }
  flush();
  return out.filter(Boolean).join('\n');
}

/**
 * Handles words hyphenated across line breaks. "join" drops the hyphen ("detec-\ntion" -> "detection"),
 * which suits quote matching; "keep" keeps it ("not-\nexist" -> "not-exist"), which keeps compound
 * words and URLs intact for reading.
 */
export function dehyphenate(s: string, mode: 'join' | 'keep' = 'join'): string {
  return s.replace(/(\p{Ll})-\n(\p{Ll})/gu, mode === 'join' ? '$1$2' : '$1-$2');
}

export interface PdfText {
  text: string;
  pages: number;
  links: string[];
  warnings: string[];
}

export async function pdfToText(data: Uint8Array, opts: { maxPages?: number; hyphens?: 'join' | 'keep' } = {}): Promise<PdfText> {
  const maxPages = opts.maxPages ?? 300;
  const doc = await getDocumentProxy(new Uint8Array(data));
  const warnings: string[] = [];
  const pageCount = doc.numPages;
  const pages = Array.from({ length: Math.min(pageCount, maxPages) }, (_, i) => i + 1);
  if (pageCount > maxPages) warnings.push(`Only the first ${maxPages} of ${pageCount} pages were read.`);
  const { items } = await extractTextItems(doc, { pages });
  let twoColumnPages = 0;
  const pageTexts = items.map((pageItems) => {
    const its = pageItems as unknown as TextItem[];
    if (findGutter(its) !== undefined) twoColumnPages++;
    return orderPage(its);
  });
  let links: string[] = [];
  try {
    const l = await extractLinks(doc, { pages });
    links = [...new Set(l.links.flat().filter((u) => /^https?:/i.test(u)))];
  } catch (err) {
    warnings.push(`Link annotations could not be read: ${(err as Error).message}`);
  }
  const text = dehyphenate(pageTexts.join('\n\n'), opts.hyphens ?? 'join');
  if (text.replace(/\s/g, '').length < 50 * pages.length * 0.2) {
    warnings.push('Little or no text layer was found. This may be a scanned PDF; read its pages visually instead.');
  }
  if (twoColumnPages > 0) warnings.push(`Two-column layout detected on ${twoColumnPages} page(s); text was reordered column by column.`);
  await doc.cleanup();
  return { text, pages: pageCount, links, warnings };
}
