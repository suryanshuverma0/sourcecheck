import { readFileSync } from 'node:fs';
import { Cite, plugins } from '@citation-js/core';
import '@citation-js/plugin-csl';
import '@citation-js/plugin-bibtex';
import type { WorkRecord } from '../sources/types.js';
import { surnameKey } from '../match/normalize.js';

export type CitationStyle = 'apa' | 'mla' | 'bibtex';

let mlaRegistered = false;
function ensureMla(): void {
  if (mlaRegistered) return;
  // MLA 9th edition CSL style, © Citation Style Language contributors, CC BY-SA 3.0.
  const xml = readFileSync(new URL('../../styles/modern-language-association.csl', import.meta.url), 'utf8');
  plugins.config.get('@csl').styles.add('mla', xml);
  mlaRegistered = true;
}

export interface CslItem {
  id: string;
  type: string;
  title: string;
  author?: Array<{ family: string; given?: string }>;
  issued?: { 'date-parts': number[][] };
  'container-title'?: string;
  volume?: string;
  issue?: string;
  page?: string;
  DOI?: string;
  URL?: string;
  publisher?: string;
  'citation-key'?: string;
}

export function toCsl(rec: WorkRecord): CslItem {
  const key = `${surnameKey(rec.authors[0]?.family ?? '') ?? 'ref'}${rec.year ?? ''}`;
  return {
    id: key,
    'citation-key': key,
    type: rec.type,
    title: rec.title.replace(/^\s*(RETRACTED|WITHDRAWN)\s*:\s*/i, ''),
    author: rec.authors.map((a) => ({ family: a.family, given: a.given })),
    issued: rec.year ? { 'date-parts': [[rec.year]] } : undefined,
    'container-title': rec.journal,
    volume: rec.volume,
    issue: rec.issue,
    page: rec.pages,
    DOI: rec.doi,
    URL: rec.doi ? undefined : rec.recordUrl,
    publisher: rec.publisher,
  };
}

/** Formats a matched record as a citation. Output comes only from database fields. */
export function formatCitation(rec: WorkRecord, style: CitationStyle): string {
  const cite = new Cite(toCsl(rec));
  if (style === 'bibtex') return String(cite.format('bibtex')).trim();
  if (style === 'mla') ensureMla();
  return String(cite.format('bibliography', { format: 'text', template: style, lang: 'en-US' })).trim();
}

/** Parses BibTeX into CSL items (used by extract_document for .bib files). */
export function parseBibtex(text: string): CslItem[] {
  const cite = new Cite(text, { forceType: '@biblatex/text' });
  return cite.data as CslItem[];
}
