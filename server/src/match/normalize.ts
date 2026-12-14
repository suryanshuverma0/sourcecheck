/** Text normalization shared by matching, quoting and DOI handling. */

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…', shy: '',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Removes HTML/JATS/MathML tags and decodes entities. */
export function stripMarkup(s: string): string {
  return decodeEntities(s.replace(/<[^>]*>/g, ' '));
}

export function foldDiacritics(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[æ]/g, 'ae')
    .replace(/[œ]/g, 'oe')
    .replace(/[øØ]/g, 'o')
    .replace(/[łŁ]/g, 'l')
    .replace(/[đĐ]/g, 'd');
}

const NOTICE_PREFIX = /^\s*(retracted|withdrawn|retraction|expression of concern|retracted article|withdrawn article)\s*(article)?\s*[:.\-–—]\s*/i;

/** Normalized form of a title for comparison: lowercase ASCII words separated by single spaces. */
export function normalizeTitle(s: string): string {
  return foldDiacritics(stripMarkup(s))
    .replace(NOTICE_PREFIX, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['‘’`´]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function tokens(s: string): string[] {
  const n = normalizeTitle(s);
  return n ? n.split(' ') : [];
}

const STOP = new Set([
  'a', 'an', 'the', 'of', 'and', 'or', 'in', 'on', 'for', 'to', 'with', 'by', 'at', 'from', 'as', 'is', 'are',
  'its', 'into', 'via', 'vs', 'versus', 'de', 'la', 'le', 'el', 'der', 'die', 'das', 'und',
]);

export function contentTokens(s: string): string[] {
  return tokens(s).filter((t) => !STOP.has(t));
}

// ---------- DOI ----------

const DOI_RE = /10\.\d{4,9}\/[^\s"'<>]+/i;

export function normalizeDoi(raw: string | undefined | null): string | undefined {
  if (!raw) return undefined;
  let s = raw.trim();
  try {
    s = decodeURIComponent(s);
  } catch {
    // Keep as is when it is not URI-encoded.
  }
  s = s.replace(/^(https?:\/\/)?(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '');
  const m = s.match(DOI_RE);
  if (!m) return undefined;
  return trimDoiTail(m[0]).toLowerCase();
}

function trimDoiTail(doi: string): string {
  let d = doi.replace(/[.,;:]+$/, '');
  // Drop closing brackets that belong to the surrounding sentence, not the DOI.
  for (const [open, close] of [['(', ')'], ['[', ']'], ['{', '}']] as const) {
    while (d.endsWith(close) && count(d, close) > count(d, open)) {
      d = d.slice(0, -1).replace(/[.,;:]+$/, '');
    }
  }
  return d;
}

function count(s: string, ch: string): number {
  return s.split(ch).length - 1;
}

/** Finds the first DOI in free text. */
export function extractDoi(text: string | undefined): string | undefined {
  if (!text) return undefined;
  const m = text.match(/(?:doi\.org\/|doi:\s*)?(10\.\d{4,9}\/[^\s"'<>]+)/i);
  return m ? normalizeDoi(m[1]) : undefined;
}

// ---------- Names ----------

const PARTICLES = new Set([
  'van', 'von', 'de', 'der', 'den', 'del', 'della', 'di', 'da', 'du', 'le', 'la', 'al', 'el', 'bin', 'ibn', 'dos',
  'das', 'ten', 'ter', 'st', 'saint', 'mac', 'y', 'e', 'zu', 'af', 'av',
]);

function familyPart(name: string): string | undefined {
  const s = foldDiacritics(stripMarkup(name)).replace(/\bet\.?\s*al\.?/gi, '').trim();
  if (!s) return undefined;
  if (s.includes(',')) return s.split(',')[0]!;
  const parts = s.split(/\s+/).filter(Boolean);
  const last = parts[parts.length - 1] ?? '';
  // Vancouver "Smith JA" / "Smith J.A.": trailing initials in capitals.
  if (parts.length >= 2 && parts.length <= 4 && /^([A-Z]{1,3}|([A-Z]\.){1,3})$/.test(last)) {
    return parts.slice(0, -1).join(' ');
  }
  return last;
}

/**
 * Comparison keys for a person's surname: each word of the family name (particles removed, hyphens
 * split), folded to ASCII. Accepts "Last, First", "First Last", "Last FM" (Vancouver), "F. Last".
 * Two people match when their key sets intersect.
 */
export function surnameKeys(name: string): string[] {
  const family = familyPart(name);
  if (!family) return [];
  return family
    .toLowerCase()
    .replace(/['’`]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !PARTICLES.has(w));
}

/** The main surname key (last word of the family name). */
export function surnameKey(name: string): string | undefined {
  const k = surnameKeys(name);
  return k[k.length - 1];
}
