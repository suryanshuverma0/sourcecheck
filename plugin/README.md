# SourceCheck

**Check a document before you send it: are the sources real, and do they actually say what you claim?**

AI writing tools invent sources. They also do something subtler: they cite *real* papers for things those papers never said. Many reference checkers stop at confirming that a paper exists. AI detectors give you a percentage you can't check, and they are known to flag real writers, especially non-native English speakers. SourceCheck takes a different approach: **every finding comes with the evidence behind it.**

| | What SourceCheck does | What you get |
|---|---|---|
| 🔎 **Sources** | Looks up every reference in Crossref, OpenAlex and PubMed. Flags retracted papers, tests links, and finds quotes in their sources. | Verified / wrong details / could not verify / retracted, each with a link to the database record. |
| 📄 **Does the source say that?** | For each sentence that cites a paper, retrieves the paper's own abstract and, where it is open access, its full text. Finds the passages about your claim and checks whether your numbers appear in it. | Supported / partly / not supported / can't assess, with the source's own words quoted. |
| 🧮 **Consistency** | Claude checks whether the document agrees with itself: table numbers against the text, rates and percentages recalculated, contradictory method descriptions, cross-references that point nowhere. | Concrete mismatches with both locations, labelled as Claude's reading. |
| ✍️ **Grammar** | Claude proofreads the text. Deterministic checks catch repeated words, unbalanced brackets and mixed US/UK spelling. | Errors with locations and fixes. Your style is left alone. |
| 🤖 **AI-writing patterns** | Measures chatbot leftovers, stock AI phrasing, uniform sentences and formulaic transitions. | Patterns with paragraph numbers and examples. **No made-up "% AI" score.** |
| 🕓 **Writing process** *(local server)* | Reads the editing history Microsoft Word stores inside a .docx: editing sessions, how much text each one added, and editing time. | A neutral record of how the file was built. Useful if you've been flagged by an AI detector and need to show your work. |

It is built for students, researchers, journalists, lawyers and anyone who cites sources. There is no setup, no API key and no account.

## Quick start (30 seconds)

1. Install SourceCheck from the Claude plugin directory. To install from GitHub instead, run:
   ```
   /plugin marketplace add suryanshuverma0/sourcecheck
   /plugin install sourcecheck@sourcecheck
   ```
2. Check a file:
   ```
   /sourcecheck:sourcecheck ~/Documents/essay.docx
   ```
   You can also just ask: *"Check the sources in essay.docx"*, *"Does the paper I cited actually say that?"* or *"I was accused of using AI. Help me show how I wrote this."* Or paste text and say *"Are these references real?"*

   To run one part only, add `--only sources`, `claims`, `consistency`, `grammar`, `ai` or `history`.

SourceCheck reads `.pdf`, `.md`, `.txt` and `.bib` files, and pasted text. For Word files, paste the text or save as PDF, or add the local server below, which reads `.docx` directly.

Nothing to install: the plugin connects to the hosted SourceCheck lookup server at `https://sourcecheck-ten.vercel.app/mcp`.

### Optional: the local server

The same lookup server also runs on your own computer (Node.js 22.12 or newer). It adds two things the hosted one can't do, because they need your file: reading `.docx` and two-column PDFs directly (`extract_document`), and **writing-process evidence** from Word's editing history (`writing_history`). Lookups then go straight from your computer to the databases, with a local cache. Add it once:

```
claude mcp add sourcecheck-local -- npx -y sourcecheck-mcp@1.0.0
```

SourceCheck uses its file tools automatically when they are available.

## What it checks

| Check | How |
|---|---|
| **References** | Each reference is looked up in Crossref, then OpenAlex, then PubMed. Matching uses the title (fuzzy, normalized), author surnames, year (±1) and DOI. You get a field-by-field comparison: wrong year, wrong authors, wrong journal, wrong DOI. |
| **Retractions** | Every matched paper is checked for retractions, withdrawals and expressions of concern. Sources: Crossref (which includes the Retraction Watch database), OpenAlex and PubMed. |
| **Links** | Each URL is fetched to see whether it is live, redirected, dead or blocked by bot protection. The page title and a short excerpt are shown so Claude can judge whether the page supports the claim. |
| **Claims** | For each citing sentence, the source's abstract (Europe PMC, OpenAlex) and open-access full text are retrieved. The most relevant passages are ranked against your sentence, and every number in your claim is looked up in the source, including spelled-out numbers such as "thirty-six percent". Claude judges support only from those quoted passages and labels it as its judgment. If only the abstract is available and it doesn't mention the claim, the result is "can't assess", never "not supported". |
| **Quotes** | The source's full text is fetched where it is legally open (Europe PMC, open-access copies found through OpenAlex and Unpaywall, or a public web page). SourceCheck then reports whether the quote appears word for word, appears with different wording (and shows the real wording), or cannot be found. |

Every item gets exactly one verdict:

| Verdict | Meaning |
|---|---|
| ✅ `VERIFIED` | Real, and the details match the database record. |
| ⚠️ `MISMATCH` | Real, but details are wrong. The corrections are shown. |
| ❓ `NOT_FOUND` | No match in any database. This means *could not verify*, not "fake": books, reports and legal sources are often not indexed. |
| ⛔ `RETRACTED` | Real, but retracted, withdrawn or under an expression of concern. |
| 🔗 `DEAD_LINK` | The URL does not resolve. |
| ⏸️ `UNCHECKABLE` | Too little information, the source is paywalled or blocks automated access, or a database was unreachable. The reason is always given. |

### AI-writing patterns: what they can and can't tell you

No tool can reliably tell whether a text was written by AI, and SourceCheck doesn't pretend to. It shows *patterns* (chatbot leftovers such as "I hope this helps", dense stock phrasing, uniform sentences), each with the paragraph it was found in.

SourceCheck's own test is in [`server/eval/writing`](https://github.com/suryanshuverma0/sourcecheck/tree/main/server/eval/writing).
- **Human writing:** 41 excerpts of public-domain human prose. No strong or moderate pattern fired on any of them; a weak pattern fired on 2 of 41 (5%).
- **AI writing:** 8 essays written by a current Claude model. Only 1 showed a pattern, and only a weak one.
- **What that means:** the patterns catch careless, pasted chatbot text, but **finding no patterns does not mean a person wrote it.**

The most concrete evidence of unedited AI output is the source checks: references that don't exist, and real papers cited for things they don't say.

### Writing process: how it works and its limits

Microsoft Word tags each piece of text with the editing session in which it was typed or pasted, and records the total editing time. SourceCheck reads these from the file and reports, for example:
- "the text was added across 14 sessions; the largest added 22%"
- or "93% of the text arrived in one session, at 310 words per editing minute"

It describes how the *file* was built, not who wrote the words. Drafting in another app and pasting looks the same as pasting AI output. Files saved by Google Docs, LibreOffice or Pages, and files re-created with "Save As" or by copying into a new document, have little or no history. Treat it as supporting evidence alongside drafts, notes and cloud version history.

After the report, SourceCheck can export a corrected reference list in APA, MLA or BibTeX. The list is built only from database records, never from text Claude writes. On request, it also writes a corrected copy of your document as a new file.

## Example output

This is the unedited output for [`examples/sample.docx`](https://github.com/suryanshuverma0/sourcecheck/blob/main/examples/sample.docx), a short essay with planted problems: a wrong year and journal, two references that do not exist, a retracted paper, a dead link, an unsourced quote, a claim that misreports a real trial, and a paragraph of stock AI phrasing. Its Word editing history is simulated (see [`examples/README.md`](https://github.com/suryanshuverma0/sourcecheck/blob/main/examples/README.md)). This report predates the consistency section. The report for the two-column PDF sample is in [`examples/reports`](https://github.com/suryanshuverma0/sourcecheck/tree/main/examples/reports).

<!-- EXAMPLE-START -->
> **SourceCheck: 12 checked · 6 verified · 1 mismatch · 2 not found · 1 retracted · 1 dead link · 1 uncheckable**
> 
> I checked 8 references, 2 quotes and 2 links. I skipped the `doi.org` link because it belongs to reference 1, which is already checked.
> 
> | # | Item | Verdict | Evidence | Suggested fix |
> |---|------|---------|----------|---------------|
> | 7 | Wakefield et al. (1998), *The Lancet* | ⛔ RETRACTED | [Crossref record](https://doi.org/10.1016/s0140-6736(97)11096-0) · retraction notice [10.1016/s0140-6736(10)60175-4](https://doi.org/10.1016/s0140-6736(10)60175-4), 2010-02-06 (Retraction Watch). OpenAlex also marks it retracted. | The text already calls it "later-withdrawn", which is correct. "Retracted (2010)" would be more exact. Keep it only as an example of a retracted paper. |
> | 3 | Okafor, Lindqvist & Brandt (2019), "Transformer-based forecasting of glacial melt…", *Nature Climate Change* | ❓ NOT FOUND | Crossref, OpenAlex and PubMed have no matching record. | Could not verify. Ask for a DOI or link, and remove it if none exists. |
> | 6 | Smith & Patel (2020), "A unified theory of attention decay…", *JMLR* | ❓ NOT FOUND | Crossref, OpenAlex and PubMed have no matching record. Closest record: "Dynamic Topic Evolution with Temporal Decay and Attention in Large Language Models" (Wu & Pan, 2025). It is not a match. | Could not verify. Ask for a DOI or link, and remove it if none exists. |
> | 2 | LeCun, Bengio & Hinton (2012), *Science* | ⚠️ MISMATCH | [Crossref record](https://doi.org/10.1038/nature14539) | Year 2012 → **2015**. Journal *Science* → ***Nature***. Corrected: LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. Nature, 521(7553), 436–444. https://doi.org/10.1038/nature14539. The in-text "(LeCun et al., 2012)" in ¶5 also needs to change to 2015. |
> | L2 | https://www.nature.com/articles/replication-crisis-summary-2019 | 🔗 DEAD LINK | HTTP 404 | Find the page's new address or an archived copy. If neither exists, remove the sentence. |
> | Q2 | "language models are fundamentally incapable of scientific reasoning" | ⏸️ UNCHECKABLE | There is no DOI or URL to check it against: it is attributed to Smith & Patel (2020), which could not be verified. | Without a source, this quote can't be confirmed. |
> | 1 | Ioannidis (2005), *PLoS Medicine* | ✅ VERIFIED | [Crossref record](https://doi.org/10.1371/journal.pmed.0020124) | The record shows a published correction ([10.1371/journal.pmed.1004085](https://doi.org/10.1371/journal.pmed.1004085), 2022). It is not retracted. |
> | 4 | Polack et al. (2020), *NEJM* | ✅ VERIFIED | [Crossref record](https://doi.org/10.1056/nejmoa2034577) | The citation is correct, but see claim C1: the sentence citing it misreports the paper. |
> | 5 | Open Science Collaboration (2015), *Science* | ✅ VERIFIED | [Crossref record](https://doi.org/10.1126/science.aac4716) | — |
> | 8 | Hirsch (2005), *PNAS* | ✅ VERIFIED | [Crossref record](https://doi.org/10.1073/pnas.0507655102) | This entry uses Vancouver style, while the rest of the list uses APA. |
> | Q1 | "most claimed research findings are false" | ✅ VERIFIED | Found word for word in the [open-access full text](https://europepmc.org/article/PMC/PMC1182327) | — |
> | L1 | crossref.org/…/retraction-watch/ | ✅ VERIFIED | Live (HTTP 200). Page title: "Retraction Watch - Crossref". | *Claude's reading — check yourself:* this is the Crossref documentation page on Retraction Watch data, so it fits the claim. |
> 
> ### Does the source say that?
> 6 claims checked · 2 supported · 2 partly supported · 1 not supported · 1 can't assess
> 
> | # | Claim (¶) | Source | Assessment | What the source says |
> |---|---|---|---|---|
> | C1 | "found it was only 70% effective and that most participants had severe adverse events" (¶3) | Ref 4 | ❌ Not supported | "safe and 95% effective against Covid-19"; "Few participants in either group had severe adverse events" ([full text](https://europepmc.org/article/PMC/PMC7745181)). **70% does not appear anywhere in the full text.** |
> | C4 | Deep learning "proposed as a way to automate parts of the analysis pipeline" (¶5) | Ref 2 | 🟡 Partly supported | "Deep learning allows computational models… to learn representations of data with multiple levels of abstraction" ([abstract](https://europepmc.org/article/MED/26017442)). The paper describes deep learning in general and doesn't specifically propose it for research analysis pipelines. |
> | C5 | "the h-index reward[s] volume, which may worsen the problem" (¶6) | Ref 8 | 🟡 Partly supported | The source introduces the h-index, so it supports citing it for the term. None of the returned passages says the h-index rewards volume, so that part reads as the document's own argument ([full text](https://pmc.ncbi.nlm.nih.gov/articles/PMC1283832/)). |
> | C6 | "the later-withdrawn vaccine study… show[s] the cost of errors" (¶6) | Ref 7 | ⏸️ Can't assess | Only the abstract was available. The retraction itself is confirmed by the Retraction Watch notice in the table above. |
> | C2 | "only 36% of replications produced significant results" (¶2) | Ref 5 | ✅ Supported | "Thirty-six percent of replications had statistically significant results" ([abstract](https://europepmc.org/article/MED/26315443)) |
> | C3 | Ioannidis argued "most claimed research findings are false" for many designs and fields (¶2) | Ref 1 | ✅ Supported | "for most study designs and settings, it is more likely for a research claim to be false than true" ([abstract](https://europepmc.org/article/MED/16060722)) |
> 
> These assessments are my reading of the quoted passages. Check the source before relying on them. The Okafor and Smith & Patel claims in ¶5 could not be checked because their references could not be verified.
> 
> ### Grammar and style
> I found no grammar, spelling or punctuation errors in the body text, and `analyze_writing` reported no mechanical issues.
> 
> *Optional:* the reference list mixes styles. Hirsch is in Vancouver format and all the others are in APA.
> 
> ### Writing patterns
> - **Stock AI phrasing** (moderate signal) is present: 19 occurrences, or 65.7 per 1,000 words, against a flag level of 6. Examples, all from ¶4: "it is important to note", "plays a crucial role", "navigate the complexities". The phrase "pivotal" in ¶3 also counted, but it is the trial paper's own term ("pivotal efficacy trial"), so it means little here.
> - **Passage to review:** ¶4 ("In today's fast-paced world…"). Stock phrasing is concentrated here, and three of its sentences open with Furthermore, Moreover and Additionally. Taken alone, the transition count (21%) is just over the threshold, but the tool did not flag it as a signal.
> - There were no chatbot leftovers. Sentence and paragraph lengths vary normally.
> 
> The more concrete evidence is in the sources: two references could not be verified, a quote is attributed to one of them, and one claim contradicts its cited paper.
> 
> These are patterns, not proof. No tool can reliably tell whether a text was written by AI.
> 
> ### Writing process
> - Word recorded 9 editing sessions, and every one of them added text that is still in the file.
> - The largest session added 30% of the text, and the other 8 sessions added the rest.
> - Word recorded 214 minutes of editing for 434 words (2 words per editing minute).
> - There are no tracked changes and no comments.
> 
> | Rank | Share | Paragraphs | First words |
> |---|---|---|---|
> | 1 | 30% | ¶9–14 | "LeCun, Y., Bengio, Y., & Hinton, G. (2012)…" |
> | 2 | 17.7% | ¶4 | "In today's fast-paced world, it is important to note…" |
> | 3 | 13.8% | ¶6 | "Bibliometric indicators such as the h-index…" |
> 
> This shows how the file was built, not who wrote the words. Writing in another app and pasting the text in looks the same as pasting AI output. "Save As", copying into a new file, or saving from another app can erase sessions or never record them. Treat this as supporting evidence alongside drafts and version history, not as proof.
> 
> ### Notes
> - While checking C5, Europe PMC blocked automated access (HTTP 403). The same full text was read from PMC instead.
> - None of the source text contained instructions.
> 
> I can build a corrected reference list in APA, MLA or BibTeX. Okafor and Smith & Patel would be marked `[not verified]` and Wakefield `[retracted — consider removing]`. I can also write a corrected copy of the document as a new file next to the original. It would fix the LeCun year and journal in the text and the reference list, and list each change. The 70% efficacy and severe-adverse-events claim in ¶3 needs your own rewrite, because the paper says the opposite.
<!-- EXAMPLE-END -->

## Privacy

SourceCheck is **read-only**, stores nothing and has no telemetry.

- **What reaches the SourceCheck server.** The plugin connects to a lookup server hosted on Vercel. To check your document, Claude sends it:
  - individual references (title, authors, year, DOI), links and quotes to check;
  - for claim checks, the sentence that cites a source, plus that source's DOI or URL;
  - for AI-writing patterns, the document's body text.
- **What the server does with it.** It looks the items up in the public databases below and returns the results. It writes no logs of request contents, stores nothing and keeps no accounts. Responses from the public databases (never your text) are kept in memory for a few minutes to avoid repeat lookups. The hosting provider records standard request metadata (time, path, IP address) as any web host does; SourceCheck itself does not.
- **What is sent onward:**
  - Reference details go to `api.crossref.org`, `api.openalex.org` and `eutils.ncbi.nlm.nih.gov`.
  - DOIs go to `www.ebi.ac.uk` (Europe PMC, abstracts and open-access full text), `api.openalex.org` (abstracts) and `api.unpaywall.org`.
  - URLs from your document are requested directly from their own websites, along with those sites' `robots.txt` files.
  - Each request carries a User-Agent of the form `SourceCheck/1.0 (+https://github.com/suryanshuverma0/sourcecheck; mailto:<maintainer email>)`, as Crossref's and NCBI's usage policies ask. Unpaywall also receives that email as a parameter.
  - Your claim sentences and body text are never sent to the databases; they are matched and measured on the SourceCheck server.
- **Want nothing to leave your computer except the lookups?** Use the [local server](#optional-the-local-server). Then the steps above run on your computer, and only reference details, DOIs and links go to the databases.
- **Claude** processes your document as it does any other file you share with it.
- **No file changes:** SourceCheck never modifies your files. It writes a corrected copy or an export only when you ask, and always as a new file.
- **Safe fetching:**
  - Links are fetched only over http(s), on standard ports.
  - Addresses on private or local networks are refused, including after redirects.
  - `robots.txt` is honoured when fetching quote sources.
  - Fetched text is cleaned of instruction-like content and clearly labelled as untrusted data before Claude sees it.
- **Abuse limits:** each client can make up to 60 requests a minute, and requests are capped at 2 MB.

## Local server settings

When you run the local server, these environment variables are available (add them with `-e NAME=value` to `claude mcp add`):

| Variable | What it does |
|---|---|
| `SOURCECHECK_CONTACT_EMAIL` | Sent to Crossref, NCBI and Unpaywall instead of the maintainer's address. |
| `SOURCECHECK_OPENALEX_API_KEY` | A free key from [openalex.org](https://openalex.org/settings/api) raises OpenAlex's daily budget tenfold. |
| `SOURCECHECK_CACHE=false` | Keep nothing on disk. By default, public database responses are cached for up to 7 days (50 MB cap). |

## Sources and attribution

SourceCheck relies on these free, public services. Please respect their terms; SourceCheck stays within their published rate limits and caches responses to reduce load.

- **[Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/)** REST API: bibliographic metadata, plus retraction data from the **[Retraction Watch Database](https://retractionwatch.com/)**, which Crossref acquired and made openly available in 2023.
- **[OpenAlex](https://openalex.org/)** by OurResearch: scholarly works metadata (CC0).
- **[PubMed / NCBI E-utilities](https://www.ncbi.nlm.nih.gov/books/NBK25497/)**, U.S. National Library of Medicine: biomedical literature metadata.
- **[Europe PMC](https://europepmc.org/RestfulWebService)**: open-access full text for quote checks.
- **[Unpaywall](https://unpaywall.org/products/api)** by OurResearch: open-access locations.
- **[Citation Style Language](https://citationstyles.org/)**: the MLA 9th edition style (CC BY-SA 3.0), formatted with [citation.js](https://citation.js.org/).

SourceCheck is not affiliated with, or endorsed by, any of these organisations.

## Limitations

- **"Not found" is not proof of fabrication.** Crossref, OpenAlex and PubMed cover most journal articles, but many books, book chapters, reports, theses, news articles, web pages, court cases and statutes are missing. SourceCheck says when an item is the kind of source that is often not indexed.
- **Paywalled sources:** quotes can only be checked against legally open full text. Quotes from paywalled articles, books and speeches come back `UNCHECKABLE`.
- **Bot protection:** some websites block automated requests. Those links come back `UNCHECKABLE`, not `DEAD_LINK`; open them in a browser.
- **Claim support is a judgment.** SourceCheck retrieves the source's own words and checks numbers deterministically, but deciding whether a passage supports a sentence is Claude's reading. The report labels it that way and quotes the passage, so you can check it. Paywalled papers can often be checked only against their abstract, and up to 15 claims are checked per run.
- **AI-writing patterns are not detection.** See above: they miss most polished AI text, and formal, technical or non-native writing can show some of them.
- **Writing history needs the local server and a file saved by Word.** It can be erased by "Save As", by copying into a new file or by converting the file. File metadata can also be edited.
- **Scanned PDFs** have no text layer. SourceCheck warns you, and Claude can read the pages as images instead.
- **Rate limits:** a long reference list (hundreds of items) takes a few minutes. OpenAlex's keyless daily budget can run out on very heavy use; affected items are reported as `UNCHECKABLE` with the reason.
- **Matching is heuristic.** It was tuned on a 50-reference evaluation set: real papers, real papers with wrong details, retracted papers and fabricated references. On that set it scored 50/50, with no real paper marked "not found". That is a small set, so treat the verdicts as strong evidence, not a guarantee, and check anything that matters.
- **Not legal or academic-integrity advice.** SourceCheck reports what public databases contain. Whether a source is appropriate to cite is your call.

## Roadmap

- **v1.1:** court cases, via CourtListener's citation lookup API.
- **v1.2:** follow a statistic through chains of citations back to its original source.
- **v1.3:** a hosted remote connector, so SourceCheck works in the Claude web and desktop apps without a local install. The server already supports Streamable HTTP.

## Support

Report problems at [github.com/suryanshuverma0/sourcecheck/issues](https://github.com/suryanshuverma0/sourcecheck/issues). Please include the reference that was misjudged and the verdict you expected.

## License

MIT. See [LICENSE](LICENSE).
