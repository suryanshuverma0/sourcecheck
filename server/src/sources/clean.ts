import { cleanField } from '../text/sanitize.js';
import type { WorkRecord } from './types.js';

/**
 * Sanitizes every text field of a database record at ingestion, so no downstream output
 * (matched record, differences, corrected citation) can carry injected instructions.
 */
export function cleanRecord(r: WorkRecord): WorkRecord {
  const c = (s: string | undefined, n = 400) => (s === undefined ? undefined : cleanField(s, n));
  return {
    ...r,
    title: cleanField(r.title, 600),
    altTitles: r.altTitles.map((t) => cleanField(t, 600)),
    authors: r.authors.map((a) => ({ family: cleanField(a.family, 150), given: c(a.given, 150) })),
    journal: c(r.journal, 300),
    journalAlt: r.journalAlt.map((j) => cleanField(j, 300)),
    volume: c(r.volume, 40),
    issue: c(r.issue, 40),
    pages: c(r.pages, 40),
    publisher: c(r.publisher, 200),
    retractionSignals: r.retractionSignals.map((n) => ({ ...n, label: c(n.label, 200) })),
  };
}
