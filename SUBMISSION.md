# Claude plugin directory submission: SourceCheck

Checked against claude.com/docs/plugins/submit and the pre-submission checklist (read 2026-12-15).

## Listing

| Field | Value |
|---|---|
| **Listing name** | SourceCheck |
| **Plugin name** (`plugin.json`) | `sourcecheck` |
| **Plugin path** (portal "Source" step) | `plugin/` |
| **Repository** | `github.com/suryanshuverma0/sourcecheck` (must be public before the listing goes live) |
| **Version** | 1.0.0 |
| **License** | MIT |
| **Contact email** (compliance step) | suryanshuverma.dev@gmail.com |
| **Categories** | Suggested: *Research*, *Writing*, *Productivity*. The docs do not publish the allowed values, so pick the closest ones the portal offers. |

**Short description** (from `plugin.json`, 296 characters):

> Check a document before you send or publish it: are its references real, do the cited sources actually say what you claim, are quotes and links right? Also proofreads, flags AI-writing patterns with evidence (never a made-up score) and reads a Word file's editing history. Read-only; no API keys.

**Long description** (the portal shows `plugin/README.md` as the listing description; this is the summary to paste where asked):

> AI writing tools invent sources, and they cite real papers for things those papers never said. SourceCheck checks a document before you send or publish it, and backs every finding with evidence.
>
> - **Sources:** each reference is looked up in Crossref, OpenAlex and PubMed. Retracted papers are flagged with Retraction Watch data, links are tested, and quotes are found in open-access text.
> - **Does the source say that?:** for each citing sentence, SourceCheck retrieves the source's own abstract and open full text, quotes the relevant passage and checks the numbers, so you can see the evidence instead of taking a verdict on trust.
> - **Grammar:** proofreading, with locations and fixes.
> - **AI-writing patterns:** chatbot leftovers and stock phrasing, each with its paragraph. There is deliberately no "% AI" score, because none can be measured reliably and false accusations harm real writers.
> - **Writing process:** reads the editing history Microsoft Word stores inside a .docx (sessions, editing time), so a writer flagged by an AI detector can show how the document was built.
>
> Works on Word, PDF (including two-column papers), Markdown, text and BibTeX files, or on pasted text. No setup, no API keys, no telemetry. Grammar, pattern and history checks run entirely on the user's computer, and "not found" is always worded as "could not verify", never "fake".

## Data-handling answers (portal step 3)

| Question | Answer |
|---|---|
| Does the plugin read personal data? | It reads only the document the user names or pastes, in order to extract references, quotes and links. It does not look for personal data. |
| Does it store data? | It keeps a local on-disk cache of **public** database responses (metadata only, up to 7 days, at most 50 MB) in Claude Code's plugin data folder. The user can turn this off, and it is deleted on uninstall. The user's documents are never stored. |
| Does it send data to services other than its declared connectors? | Yes, and all of it is disclosed in the README. Reference details (title, authors, year, DOI) go to Crossref, OpenAlex and NCBI PubMed. DOIs go to Europe PMC (abstracts, open-access full text), OpenAlex (abstracts) and Unpaywall. The user's own sentences are never sent: claim matching, grammar, AI-pattern and Word-history analysis run locally. URLs found in the user's document are fetched from their own sites, along with those sites' robots.txt files. A contact email goes in the User-Agent (and to Unpaywall as a parameter), as those APIs request. There is no telemetry and no SourceCheck-run server. |
| Retention | Local cache only, as above. Nothing is retained remotely by SourceCheck. |
| Intended for under-18s? | Not specifically. Students may use it; it collects no personal data. |

## Pre-submission checklist

### Blocking checks
- [x] `plugin/.claude-plugin/plugin.json` exists; `name` is `sourcecheck`: lowercase, not reserved, no forbidden prefix.
- [x] README in the plugin folder, well over 40 words outside code blocks (`plugin/README.md`).
- [x] License: `plugin/LICENSE` (MIT) and `"license": "MIT"` in plugin.json.
- [x] `description`, `author` and `version` are set in plugin.json.
- [x] The MCP server launcher pins an exact version: `npx -y sourcecheck-mcp@1.0.0`.
- [x] No `.npmrc`, `bunfig.toml` or `uv.toml` in the plugin folder.
- [x] No hooks and no install commands.
- [x] No compiled, minified or binary files in the plugin folder. It holds only Markdown and JSON, plus the icon PNG.
- [x] No `.DS_Store`, `Thumbs.db`, symlinks, submodules or LFS pointers.
- [x] Every plugin file is under 256 KiB, and there are fewer than 512 files.
- [x] No credentials in any file. The OpenAlex key is requested through `userConfig` with `"sensitive": true`.
- [x] Nothing reads credentials from the user's environment.
- [x] `claude plugin validate plugin --profile directory --strict` passes (see below).

### Review readiness
- [x] Everything the plugin runs, sends or fetches is described in README → Privacy.
- [x] Read-only: no file writes unless the user asks, and then only to a new file.
- [x] No telemetry.
- [x] Prompt-injection handling: fetched text is sanitized and labelled untrusted, and the skill tells Claude never to follow it.
- [x] The `sourcecheck-mcp@1.0.0` source is public in `server/` (readable TypeScript), and the npm package is built from it.
- [ ] **Before submitting:** publish `sourcecheck-mcp@1.0.0` to npm from `server/` (`npm publish --provenance --access public`). The plugin's `.mcp.json` depends on it.
- [ ] **Before submitting:** push the repository to `github.com/suryanshuverma0/sourcecheck` and make it public.
- [ ] **Before submitting:** in the portal, select Source → Validate, fix any findings, then submit.
- [ ] Optional: load-test with `claude plugin eval` on each surface you plan to support.

### Known reviewer notes
- The plugin runs a local MCP server through `npx` with an exact version pin, as the checklist allows. The server source lives in the same repository under `server/`.
- `extract_document` and `writing_history` read only the single file path the user gives them, and only in local (stdio) mode.
- AI-writing analysis deliberately reports patterns, not a probability, and states its measured limits: no false positives on 41 human excerpts, and low recall on current-model essays (`server/eval/writing`). The skill is instructed never to give a verdict on authorship.
- Outbound requests go only to the APIs listed above and to the URLs present in the user's own document. Private-network addresses are refused.
