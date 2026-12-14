# Changelog

All notable changes to SourceCheck are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-15

### Added
- Hosted lookup server at `https://sourcecheck-ten.vercel.app/mcp`: the plugin connects to it, so there is nothing to install. It is stateless, keeps no logs of request contents, and rate-limits each client. The local server (`npx -y sourcecheck-mcp@1.0.0`) stays available for `.docx` reading and Word writing-process evidence.
- `/sourcecheck:sourcecheck` skill: extracts references, quotes and links from pasted text, `.docx`, `.pdf` (including two-column layouts), `.md`, `.txt` and `.bib` files, checks each one, and writes a report with problems listed first and suggested fixes.
- Lookup server `sourcecheck-mcp` 1.0.0 (stdio and Streamable HTTP), with nine read-only tools:
  - `verify_reference` and `verify_reference_list`: Crossref, then OpenAlex, then PubMed. Fuzzy title, author, year and DOI matching, field-level differences and corrected citations (APA, MLA, BibTeX).
  - `check_retraction`: retractions, withdrawals and expressions of concern from Crossref (including Retraction Watch data), OpenAlex and PubMed.
  - `check_url`: live, redirected, dead or bot-blocked, with the page title and an excerpt.
  - `find_quote`: exact or approximate quote matching against open-access full text and public pages.
  - `extract_document`: local text extraction with two-column PDF reordering. Local (stdio) mode only.
- `check_claim`: retrieves the cited source's abstract and open-access full text, ranks the passages most relevant to the citing sentence (BM25), and checks whether each number in the claim appears in the source, including spelled-out numbers. The skill judges support from the quoted passages: supported, partly supported, not supported, or can't assess.
- `analyze_writing`: local measurement of AI-writing patterns (chatbot leftovers, stock phrasing, uniform sentence and paragraph length, formulaic transitions, three-item lists) and mechanical errors. Reports patterns with locations, and never a probability score. Evaluation set in `server/eval/writing`.
- `writing_history`: reads Microsoft Word's editing-session IDs (rsids), editing time, tracked changes and file dates from a local .docx, and reports how the surviving text was built up. Local (stdio) mode only.
- Consistency review in the skill: table figures against the text, derived rates, contradictory descriptions and broken cross-references, labelled as Claude's reading.
- `extract_document` returns long documents in parts (`offset` / `next_offset`), so a full paper never exceeds the tool-output limit.
- Grammar and style proofreading in the skill, done by Claude, merged with the deterministic mechanical checks.
- Six verdicts: `VERIFIED`, `MISMATCH`, `NOT_FOUND`, `RETRACTED`, `DEAD_LINK`, `UNCHECKABLE`.
- Safety:
  - Untrusted-text sanitizing against prompt injection.
  - SSRF protection, including on redirects and DNS rebinding.
  - robots.txt support for quote fetching.
  - Per-API rate limits, backoff, timeouts and a bounded local cache.
- Optional settings: contact email, OpenAlex API key, cache on/off.
