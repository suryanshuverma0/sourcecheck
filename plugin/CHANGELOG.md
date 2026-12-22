# Changelog

All notable changes to SourceCheck are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [1.1.0] - 2026-12-23

### Added
- Word (`.docx`) documents. In the Claude apps, an attached Word file is used directly. In Claude Code, SourceCheck extracts the text from the file, including footnotes and endnotes, so references kept there are checked too.

## [1.0.0] - 2026-12-15

### Added
- Hosted lookup server at `https://sourcecheck-ten.vercel.app/mcp`: the plugin connects to it, so there is no setup. It is stateless, keeps no logs of request contents, and rate-limits each client.
- `/sourcecheck:sourcecheck` skill: extracts references, quotes and links from pasted text and `.pdf`, `.md`, `.txt` and `.bib` files, checks each one, and writes a report with problems listed first and suggested fixes.
- Lookup server with seven read-only tools:
  - `verify_reference` and `verify_reference_list`: Crossref, then OpenAlex, then PubMed. Fuzzy title, author, year and DOI matching, field-level differences and corrected citations (APA, MLA, BibTeX).
  - `check_retraction`: retractions, withdrawals and expressions of concern from Crossref (including Retraction Watch data), OpenAlex and PubMed.
  - `check_url`: live, redirected, dead or bot-blocked, with the page title and an excerpt.
  - `find_quote`: exact or approximate quote matching against open-access full text and public pages.
- `check_claim`: retrieves the cited source's abstract and open-access full text, ranks the passages most relevant to the citing sentence (BM25), and checks whether each number in the claim appears in the source, including spelled-out numbers. The skill judges support from the quoted passages: supported, partly supported, not supported, or can't assess.
- `analyze_writing`: measurement of AI-writing patterns (chatbot leftovers, stock phrasing, uniform sentence and paragraph length, formulaic transitions, three-item lists) and mechanical errors. Reports patterns with locations, and never a probability score. Evaluation set in `server/eval/writing`.
- Consistency review in the skill: table figures against the text, derived rates, contradictory descriptions and broken cross-references, labelled as Claude's reading.
- Grammar and style proofreading in the skill, done by Claude, merged with the deterministic mechanical checks.
- Six verdicts: `VERIFIED`, `MISMATCH`, `NOT_FOUND`, `RETRACTED`, `DEAD_LINK`, `UNCHECKABLE`.
- Safety:
  - Untrusted-text sanitizing against prompt injection.
  - SSRF protection, including on redirects and DNS rebinding.
  - robots.txt support for quote fetching.
  - Per-API rate limits, backoff, timeouts and a bounded cache.
