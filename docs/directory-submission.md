# Claude plugin directory submission: SourceCheck

> **Record of the submission.** SourceCheck v1.0.0 was approved and published in the Claude plugin directory in December 2026.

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

**Short description** (from `plugin.json`, 259 characters):

> Check a document before you send or publish it: are its references real, do the cited sources actually say what you claim, are quotes and links right? Also proofreads and flags AI-writing patterns with evidence (never a made-up score). Read-only; no API keys.

**Long description** (the portal shows `plugin/README.md` as the listing description; this is the summary to paste where asked):

> AI writing tools invent sources, and they cite real papers for things those papers never said. SourceCheck checks a document before you send or publish it, and backs every finding with evidence.
>
> - **Sources:** each reference is looked up in Crossref, OpenAlex and PubMed. Retracted papers are flagged with Retraction Watch data, links are tested, and quotes are found in open-access text.
> - **Does the source say that?:** for each citing sentence, SourceCheck retrieves the source's own abstract and open full text, quotes the relevant passage and checks the numbers, so you can see the evidence instead of taking a verdict on trust.
> - **Grammar:** proofreading, with locations and fixes.
> - **AI-writing patterns:** chatbot leftovers and stock phrasing, each with its paragraph. There is deliberately no "% AI" score, because none can be measured reliably and false accusations harm real writers.
> - **Writing process** (with the optional local server): reads the editing history Microsoft Word stores inside a .docx (sessions, editing time), so a writer flagged by an AI detector can show how the document was built.
>
> Works on PDF, Markdown, text and BibTeX files, or on pasted text. No setup, no API keys, no telemetry, nothing stored. "Not found" is always worded as "could not verify", never "fake".

## Data-handling answers (portal step 3)

| Question | Answer |
|---|---|
| Does the plugin read personal data? | It reads only the document the user names or pastes, in order to extract references, quotes, links and claims. It does not look for personal data. |
| Where does data go? | To the SourceCheck MCP server (https://sourcecheck-ten.vercel.app/mcp, source in `server/`): references, links, quotes, claim sentences with their cited DOI or URL, and the document body text for AI-pattern measurement. From there, reference details (title, authors, year, DOI) go to Crossref, OpenAlex and NCBI PubMed; DOIs go to Europe PMC, OpenAlex and Unpaywall; URLs from the document are fetched from their own sites. Claim sentences and body text are never sent to any third party. |
| Does it store data? | No. The server writes no logs of request contents and has no database. Public database responses (never user text) are held in memory for a few minutes. The host (Vercel) keeps standard request metadata (time, path, IP) under its own retention policy. |
| Retention | None by SourceCheck. |
| Authentication | None; the server is public, read-only and rate-limited (60 requests a minute per client, 2 MB per request). |
| Intended for under-18s? | Not specifically. Students may use it; it collects no personal data. |

## Pre-submission checklist

### Blocking checks
- [x] `plugin/.claude-plugin/plugin.json` exists; `name` is `sourcecheck`: lowercase, not reserved, no forbidden prefix.
- [x] README in the plugin folder, well over 40 words outside code blocks (`plugin/README.md`).
- [x] License: `plugin/LICENSE` (MIT) and `"license": "MIT"` in plugin.json.
- [x] `description`, `author` and `version` are set in plugin.json.
- [x] The MCP server is remote (`type: http`), so the directory's local-server rules don't apply. A local variant is documented for users who want it.
- [x] No `.npmrc`, `bunfig.toml` or `uv.toml` in the plugin folder.
- [x] No hooks and no install commands.
- [x] No compiled, minified or binary files in the plugin folder. It holds only Markdown and JSON, plus the icon PNG.
- [x] No `.DS_Store`, `Thumbs.db`, symlinks, submodules or LFS pointers.
- [x] Every plugin file is under 256 KiB, and there are fewer than 512 files.
- [x] No credentials in any file, and no `userConfig`.
- [x] Nothing reads credentials from the user's environment.
- [x] `claude plugin validate plugin --profile directory --strict` passes.
- [x] `allowed-tools` lists only Read, Grep and Glob; `plugin.json` has no fields outside the directory's allowed list.

### Review readiness
- [x] Everything the plugin runs, sends or fetches is described in README → Privacy.
- [x] Read-only: no file writes unless the user asks, and then only to a new file.
- [x] No telemetry.
- [x] Prompt-injection handling: fetched text is sanitized and labelled untrusted, and the skill tells Claude never to follow it.
- [x] The `sourcecheck-mcp@1.0.0` source is public in `server/` (readable TypeScript), and the npm package is built from it.
- [x] The hosted server is deployed from `server/` (Vercel; `server/vercel.json`, entry `server/api/mcp.js`).
- [ ] Optional: publish `sourcecheck-mcp@1.0.0` to npm so the documented local server works.
- [x] Repository is public at `github.com/suryanshuverma0/sourcecheck`.
- [ ] **Before submitting:** in the portal, select Source → Validate, fix any findings, then submit.
- [ ] Optional: load-test with `claude plugin eval` on each surface you plan to support.

### Known reviewer notes
- The plugin connects to a remote MCP server the author hosts; its full source is in `server/` and it runs the same code as the npm package.
- `extract_document` and `writing_history` exist only in the optional local server and read only the file path the user gives them. The hosted server does not offer them.
- AI-writing analysis deliberately reports patterns, not a probability, and states its measured limits: no false positives on 41 human excerpts, and low recall on current-model essays (`server/eval/writing`). The skill is instructed never to give a verdict on authorship.
- Outbound requests go only to the APIs listed above and to the URLs present in the user's own document. Private-network addresses are refused.
