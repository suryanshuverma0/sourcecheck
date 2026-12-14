import type { Deps } from '../deps.js';
import { TTL } from '../deps.js';
import { describeError } from '../net/errors.js';
import { crossrefByDoi } from '../sources/crossref.js';
import { openAlexByDoi } from '../sources/openalex.js';
import type { NoticeType, RetractionNotice, SourceStatus } from '../sources/types.js';

export type RetractionStatus = 'retracted' | 'withdrawn' | 'expression_of_concern' | 'corrected' | 'none';

export interface RetractionResult {
  verdict: 'RETRACTED' | 'VERIFIED' | 'NOT_FOUND' | 'UNCHECKABLE';
  doi: string;
  status: RetractionStatus;
  reason: string;
  notices: RetractionNotice[];
  sources_checked: SourceStatus[];
}

const RANK: Record<NoticeType, number> = { retraction: 4, withdrawal: 3, expression_of_concern: 2, correction: 1, other: 0 };

export function statusFromNotices(notices: RetractionNotice[]): RetractionStatus {
  const top = notices.reduce<NoticeType | undefined>((acc, n) => (acc === undefined || RANK[n.type] > RANK[acc] ? n.type : acc), undefined);
  switch (top) {
    case 'retraction':
      return 'retracted';
    case 'withdrawal':
      return 'withdrawn';
    case 'expression_of_concern':
      return 'expression_of_concern';
    case 'correction':
      return 'corrected';
    default:
      return 'none';
  }
}

function dedupe(notices: RetractionNotice[]): RetractionNotice[] {
  const seen = new Set<string>();
  return notices.filter((n) => {
    const k = `${n.type}|${n.noticeDoi ?? ''}|${n.source}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const STATUS_TEXT: Record<RetractionStatus, string> = {
  retracted: 'This work has been retracted.',
  withdrawn: 'This work has been withdrawn.',
  expression_of_concern: 'The publisher has issued an expression of concern about this work.',
  corrected: 'This work has a published correction; it is not retracted.',
  none: 'No retraction, withdrawal or expression of concern is recorded.',
};

/**
 * Retraction status of a DOI from Crossref (including Retraction Watch data) and OpenAlex.
 * `extra` adds signals already known from a matched record (e.g. PubMed publication type).
 */
export async function checkRetraction(deps: Deps, doi: string, extra: RetractionNotice[] = []): Promise<RetractionResult> {
  const sources: SourceStatus[] = [];
  const notices: RetractionNotice[] = [...extra];
  let found = false;

  try {
    const { record } = await crossrefByDoi(deps, doi, TTL.retraction);
    if (record) {
      found = true;
      notices.push(...record.retractionSignals);
      sources.push({ name: 'crossref', status: 'ok', detail: 'Includes Retraction Watch data' });
    } else {
      sources.push({ name: 'crossref', status: 'no_match', detail: 'DOI not registered with Crossref' });
    }
  } catch (err) {
    sources.push({ name: 'crossref', status: 'error', detail: describeError(err) });
  }
  try {
    const { record } = await openAlexByDoi(deps, doi, TTL.retraction);
    if (record) {
      found = true;
      notices.push(...record.retractionSignals);
      sources.push({ name: 'openalex', status: 'ok' });
    } else {
      sources.push({ name: 'openalex', status: 'no_match' });
    }
  } catch (err) {
    sources.push({ name: 'openalex', status: 'error', detail: describeError(err) });
  }

  const all = dedupe(notices);
  const status = statusFromNotices(all);
  const errored = sources.filter((s) => s.status === 'error');
  if (status === 'retracted' || status === 'withdrawn' || status === 'expression_of_concern') {
    return { verdict: 'RETRACTED', doi, status, reason: STATUS_TEXT[status], notices: all, sources_checked: sources };
  }
  if (!found) {
    if (errored.length === sources.length) {
      return {
        verdict: 'UNCHECKABLE',
        doi,
        status: 'none',
        reason: `Retraction status could not be checked: ${errored.map((e) => `${e.name}: ${e.detail}`).join('; ')}`,
        notices: all,
        sources_checked: sources,
      };
    }
    if (errored.length > 0) {
      return {
        verdict: 'UNCHECKABLE',
        doi,
        status: 'none',
        reason: `The DOI was not found in the sources that answered, and ${errored.map((e) => e.name).join(', ')} could not be reached.`,
        notices: all,
        sources_checked: sources,
      };
    }
    return { verdict: 'NOT_FOUND', doi, status: 'none', reason: 'Could not verify: this DOI is not registered in Crossref or OpenAlex.', notices: all, sources_checked: sources };
  }
  const partial = errored.length > 0 ? ` (${errored.map((e) => e.name).join(', ')} could not be reached; result based on the other source)` : '';
  return { verdict: 'VERIFIED', doi, status, reason: STATUS_TEXT[status] + partial, notices: all, sources_checked: sources };
}
