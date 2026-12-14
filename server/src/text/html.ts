import { decodeEntities } from '../match/normalize.js';

const DROP_BLOCKS = /<(script|style|noscript|svg|template|iframe|object|canvas|head|nav|footer|form|button|select)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const HIDDEN = /<(\w+)\b[^>]*(?:\shidden(?=[\s=>/])|display\s*:\s*none|visibility\s*:\s*hidden|aria-hidden\s*=\s*["']?true|font-size\s*:\s*0(?:px)?\s*[;"'])[^>]*>[\s\S]*?<\/\1\s*>/gi;
const BLOCK = /<\/?(p|div|br|li|ul|ol|tr|td|th|table|h[1-6]|section|article|header|blockquote|pre|dd|dt|dl|figure|figcaption|caption|title|sec|abstract|ref|fn)\b[^>]*>/gi;

function meta(html: string, name: string): string | undefined {
  const re = new RegExp(`<meta\\b[^>]*(?:name|property)\\s*=\\s*["']${name}["'][^>]*>`, 'i');
  const tag = html.match(re)?.[0];
  const content = tag?.match(/content\s*=\s*"([^"]*)"|content\s*=\s*'([^']*)'/i);
  const v = content?.[1] ?? content?.[2];
  return v ? decodeEntities(v).trim() : undefined;
}

/** Page title: scholarly meta tag first (citation_title), then og:title, then <title>. */
export function htmlTitle(html: string): string | undefined {
  const t = meta(html, 'citation_title') ?? meta(html, 'og:title') ?? meta(html, 'dc.title');
  if (t) return t;
  const m = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  return m ? decodeEntities(m[1]!.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim() || undefined : undefined;
}

/** Visible text of an HTML (or JATS XML) document, with hidden elements removed. */
export function htmlToText(html: string, opts: { keepLinks?: boolean } = {}): string {
  let s = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  s = s.replace(DROP_BLOCKS, ' ');
  // Repeat: hidden elements can nest.
  for (let i = 0; i < 3; i++) s = s.replace(HIDDEN, ' ');
  if (opts.keepLinks) {
    s = s.replace(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, inner: string) => {
      const text = inner.replace(/<[^>]*>/g, '').trim();
      const url = decodeEntities(href);
      if (!/^https?:/i.test(url)) return inner;
      return text && text !== url ? `${inner} (${url})` : url;
    });
  }
  s = s.replace(BLOCK, '\n').replace(/<[^>]*>/g, '');
  s = decodeEntities(s);
  return s
    .replace(/[ \t ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Main text of a JATS article (body and back matter), without the front-matter metadata. */
export function jatsToText(xml: string): string {
  const body = xml.match(/<body\b[\s\S]*<\/body>/i)?.[0] ?? xml;
  const abstract = xml.match(/<abstract\b[\s\S]*?<\/abstract>/i)?.[0] ?? '';
  return htmlToText(`${abstract}\n${body}`);
}
