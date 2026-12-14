export type SourceName = 'crossref' | 'openalex' | 'pubmed';

export interface Person {
  family: string;
  given?: string;
}

/** A bibliographic record from one database, mapped to a common shape. */
export interface WorkRecord {
  source: SourceName;
  /** Stable id in that source: DOI for Crossref, W-id for OpenAlex, PMID for PubMed. */
  id: string;
  /** Link to the record so a person can check it. */
  recordUrl: string;
  doi?: string;
  title: string;
  /** Alternative titles to compare against (title + subtitle, original language, etc.). */
  altTitles: string[];
  authors: Person[];
  /** Earliest publication year we know of, plus every year variant (online, print, issued). */
  year?: number;
  years: number[];
  journal?: string;
  journalAlt: string[];
  volume?: string;
  issue?: string;
  pages?: string;
  /** CSL type, e.g. article-journal, book, chapter, paper-conference, posted-content. */
  type: string;
  publisher?: string;
  pmid?: string;
  pmcid?: string;
  /** Citation count, used only to prefer the canonical record among equal matches. */
  citedBy?: number;
  /** Retraction signals carried by the record itself. */
  retractionSignals: RetractionNotice[];
}

export type NoticeType = 'retraction' | 'withdrawal' | 'expression_of_concern' | 'correction' | 'other';

export interface RetractionNotice {
  type: NoticeType;
  noticeDoi?: string;
  date?: string;
  source: 'retraction-watch' | 'publisher' | 'openalex' | 'pubmed' | 'title';
  label?: string;
}

/** Outcome of asking one database. "error" means it could not answer; never treated as "no match". */
export interface SourceStatus {
  name: SourceName | 'europepmc' | 'unpaywall' | 'web';
  status: 'ok' | 'no_match' | 'error' | 'skipped';
  detail?: string;
}
