<p align="center">
  <img src="docs/assets/banner.svg" alt="SourceCheck: are your sources real, and do they actually say what you claim?" width="100%">
</p>

<p align="center">
  <a href="#-get-started"><img alt="Claude plugin directory: live" src="https://img.shields.io/badge/Claude%20plugin%20directory-live-6d28d9?style=flat-square"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-0ea5e9?style=flat-square"></a>
  <a href="#-how-well-it-works"><img alt="Evaluation: 50/50 references" src="https://img.shields.io/badge/evaluation-50%2F50-16a34a?style=flat-square"></a>
  <a href="server/test"><img alt="Tests: 175 passing" src="https://img.shields.io/badge/tests-175%20passing-16a34a?style=flat-square"></a>
  <img alt="No API keys" src="https://img.shields.io/badge/API%20keys-none-64748b?style=flat-square">
  <img alt="Read-only" src="https://img.shields.io/badge/read--only-yes-64748b?style=flat-square">
</p>

<p align="center">
  <b>Check a document before you send it.</b><br>
  SourceCheck finds invented references, real papers cited for things they never said, retracted studies, misquotes and dead links.<br>
  Every finding comes with the database record or the source's own words, so you can check it yourself.
</p>

<p align="center">
  <img src="docs/assets/demo.gif" alt="Demo: SourceCheck verifies one reference, flags an invented one as not found, and shows that a cited trial reported 95%, not the 70% the essay claims." width="800">
</p>

<p align="center">
  <a href="https://sourcecheck-site.vercel.app"><b>Website</b></a> ·
  <a href="#-get-started">Get started</a> ·
  <a href="#-what-it-checks">What it checks</a> ·
  <a href="#-how-to-use-it">How to use it</a> ·
  <a href="#-example-report">Example report</a> ·
  <a href="#-how-it-works">How it works</a> ·
  <a href="#-privacy">Privacy</a> ·
  <a href="#-faq">FAQ</a>
</p>

---

## Contents

- [The problem](#-the-problem)
- [Who it's for](#-who-its-for)
- [What it checks](#-what-it-checks)
- [Get started](#-get-started)
- [How to use it](#-how-to-use-it)
- [Example report](#-example-report)
- [The six verdicts](#-the-six-verdicts)
- [How it works](#-how-it-works)
- [How well it works](#-how-well-it-works)
- [What makes it different](#-what-makes-it-different)
- [Privacy](#-privacy)
- [Limitations](#-limitations)
- [FAQ](#-faq)
- [For developers](#-for-developers)
- [Roadmap](#-roadmap)
- [Contributing and support](#-contributing-and-support)
- [Acknowledgements and license](#-acknowledgements-and-license)

---

## 🧩 The problem

AI writing tools make writing faster, and they make one kind of error much easier to produce: **sources that look right but aren't.**

There are three failures, from the obvious to the subtle:

1. **Invented references.** A citation with plausible authors, a real-sounding journal and a believable year, for a paper that doesn't exist. Lawyers have been sanctioned for filing briefs with invented cases, and journals have retracted papers with invented references.
2. **Real papers with wrong details.** The paper exists, but the year, journal, authors or DOI are wrong. The reader can't find it, and the writer looks careless.
3. **Real papers cited for things they never said.** This is the hardest to catch. The reference checks out, but the sentence citing it gets the finding wrong: a vaccine reported as "70% effective" when the trial reported 95%, or a narrow result stretched into a general claim.

Checking this by hand means opening every source, searching every database and reading every abstract. For a 40-reference paper that's hours of work, which is why it rarely gets done properly.

Existing tools each cover part of it:

- **Reference managers** format citations, but they don't tell you whether a citation is real.
- **Many reference checkers** confirm that a paper exists, then stop. They don't check whether it supports your sentence.
- **AI detectors** give you a percentage you can't verify, and they are known to flag real writers, especially non-native English speakers.

**SourceCheck checks the evidence directly.** It looks up every reference in the scholarly databases, fetches what each cited source actually says, and puts that next to your sentence. Every finding links to the record or quotes the passage, so nothing has to be taken on trust.

---

## 👥 Who it's for

| You are… | SourceCheck helps you… |
|---|---|
| 🎓 **A student** | Hand in an essay or thesis knowing every reference exists, is cited correctly and isn't retracted, and that a chatbot didn't invent any of your sources. |
| 🔬 **A researcher** | Check a manuscript's bibliography and claims before submission, catch retracted papers in your citations, and confirm that the numbers you quote match the source. |
| 🧑‍🏫 **A teacher, supervisor or reviewer** | Check a submitted paper's sources in minutes, with evidence you can show the author, not an unexplained "AI score". |
| 📰 **A journalist or fact-checker** | Confirm that a study really says what a press release or draft claims, find quotes in their original source, and test every link. |
| ⚖️ **A lawyer or policy writer** | Catch invented or wrong citations to research before a brief, report or white paper goes out. (Court-case lookup is on the [roadmap](#-roadmap).) |
| ✍️ **Anyone who publishes** | Blog posts, reports, grant applications, newsletters: anything that cites sources and has your name on it. |

---

## 🔎 What it checks

SourceCheck runs five checks. By default it runs all of them; you can ask for just one.

| | Check | What it does | What you get |
|---|---|---|---|
| 📚 | **Sources** | Looks up every reference in **Crossref**, then **OpenAlex**, then **PubMed**. Checks each matched paper for retractions (including the **Retraction Watch** database). Tests every link. Finds quotes in their open-access source. | A verdict for each item (verified, wrong details, could not verify, retracted, dead link), with a link to the database record and a corrected citation built from it. |
| 📄 | **Does the source say that?** | For each sentence that cites a paper, retrieves the paper's abstract and, where it's open access, its full text. Ranks the passages most relevant to your sentence and checks whether **every number in your claim** appears in the source, including spelled-out numbers like "thirty-six percent". | Supported, partly supported, not supported or can't assess, with the source's own words quoted next to your sentence. |
| 🧮 | **Consistency** | Claude checks whether the document agrees with itself: tables against text, percentages recalculated, contradictory method descriptions, cross-references that point nowhere. | Concrete mismatches with both locations, labelled as Claude's reading. |
| ✍️ | **Grammar** | Claude proofreads the text. Deterministic checks catch repeated words, unbalanced brackets and mixed US/UK spelling. | Errors with their locations and fixes. Your style is left alone. |
| 🤖 | **AI-writing patterns** | Measures chatbot leftovers ("I hope this helps"), stock AI phrasing, uniform sentence lengths and formulaic transitions. | Patterns with paragraph numbers, examples and rates. **No made-up "% AI" score.** |

After the report, SourceCheck can:

- **Export a corrected reference list** in APA, MLA or BibTeX. It's built only from database records, never from text Claude writes, so it can't introduce new errors.
- **Write a corrected copy** of your document as a new file, listing every change. Your original is never modified.

---

## 🚀 Get started

SourceCheck is **live in the Claude plugin directory** for Claude Code, Cowork and the Claude apps. There's nothing to configure: no account, no API key and no server to run.

### In the Claude apps and Cowork

1. Open the plugin directory in Claude.
2. Search for **SourceCheck**.
3. Add it.

### In Claude Code

Open the plugin manager, find SourceCheck in the directory and install it:

```text
/plugin
```

Or install it straight from this repository:

```text
/plugin marketplace add suryanshuverma0/sourcecheck
/plugin install sourcecheck@sourcecheck
```

### Check that it works

Paste this into Claude:

> Are these references real?
> 1. LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. *Nature*, 521, 436–444.
> 2. Smithson, R. (2021). Quantum gradient folding in transformer attention. *Journal of Neural Computing*, 14, 1–19.

You should see the first reference **verified** (with a link to its Crossref record) and the second **could not verify**, because it was made up for this test.

---

## 🧭 How to use it

Just ask Claude in plain language. SourceCheck starts when you ask about sources, citations, claims, proofreading or AI writing.

### Check a whole document

> Check the sources in thesis.docx

> Run SourceCheck on my essay. *(then attach or paste it)*

In Claude Code you can also call the command directly:

```text
/sourcecheck:sourcecheck ~/Documents/thesis.pdf
```

### Run one check only

| Say | Runs |
|---|---|
| *"Are these references real?"* · *"Verify my bibliography"* | 📚 Sources |
| *"Does the paper I cited actually say that?"* · *"Only check the claims"* | 📄 Claims |
| *"Do my tables match my text?"* | 🧮 Consistency |
| *"Proofread my essay"* | ✍️ Grammar |
| *"Does this look AI-written?"* | 🤖 AI-writing patterns |

In Claude Code, add `only` and a part name to the command: `/sourcecheck:sourcecheck paper.pdf only claims`. The parts are `sources`, `claims`, `consistency`, `grammar` and `ai`.

### What you can give it

| Input | Supported |
|---|---|
| PDF (including two-column papers) | ✅ |
| Markdown and plain text | ✅ |
| BibTeX (`.bib`) | ✅ |
| Pasted text, a single reference, or a whole bibliography | ✅ |
| Word (`.docx`) | ✅ Attach it in the Claude apps, or give the path in Claude Code |
| Older Word (`.doc`) | Save it as `.docx` or PDF first |
| Scanned PDFs (images only) | SourceCheck warns you; Claude can read the pages as images instead |

Reference styles it understands: APA, MLA, Chicago, Harvard, IEEE, Vancouver and numbered lists, as well as DOIs and plain URLs.

### After the report

> Export the corrected references as BibTeX

> Give me the reference list in APA

> Write a corrected copy of the document

### Tips

- **Long reference lists** (hundreds of items) take a few minutes; the free databases have rate limits that SourceCheck respects.
- **"Could not verify" isn't "fake".** Books, reports, theses, web pages and legal sources are often missing from scholarly databases. Ask the author for a DOI or link, or check by hand.
- **Paywalled papers** can often be checked only against their abstract. When the abstract doesn't mention a claim, SourceCheck says "can't assess", never "not supported".

---

## 📋 Example report

This is SourceCheck's report on [`examples/sample.docx`](examples/sample.docx), a short essay with planted problems. It's shortened here; the full report is in [`examples/reports`](examples/reports).

> **SourceCheck: 12 checked · 6 verified · 1 mismatch · 2 not found · 1 retracted · 1 dead link · 1 uncheckable**
>
> | # | Item | Verdict | Evidence | Suggested fix |
> |---|---|---|---|---|
> | 7 | Wakefield et al. (1998), *The Lancet* | ⛔ RETRACTED | Crossref record · retraction notice 10.1016/s0140-6736(10)60175-4, 2010 (Retraction Watch) | Keep it only as an example of a retracted paper. |
> | 3 | Okafor, Lindqvist & Brandt (2019), *Nature Climate Change* | ❓ NOT FOUND | Crossref, OpenAlex and PubMed have no matching record. | Could not verify. Ask for a DOI or link, and remove it if none exists. |
> | 2 | LeCun, Bengio & Hinton (2012), *Science* | ⚠️ MISMATCH | Crossref record 10.1038/nature14539 | Year 2012 → **2015**. Journal *Science* → ***Nature***. |
> | L2 | nature.com/articles/replication-crisis-summary-2019 | 🔗 DEAD LINK | HTTP 404 | Find the page's new address or an archived copy. |
> | 1 | Ioannidis (2005), *PLoS Medicine* | ✅ VERIFIED | Crossref record 10.1371/journal.pmed.0020124 | Has a published correction (2022); not retracted. |
>
> ### Does the source say that?
>
> | # | Claim | Assessment | What the source says |
> |---|---|---|---|
> | C1 | "found it was only 70% effective and that most participants had severe adverse events" | ❌ Not supported | "safe and 95% effective against Covid-19"; "Few participants in either group had severe adverse events". **70% does not appear anywhere in the full text.** |
> | C2 | "only 36% of replications produced significant results" | ✅ Supported | "Thirty-six percent of replications had statistically significant results" |
>
> ### Writing patterns
> - **Stock AI phrasing** (moderate signal): 19 occurrences in ¶4, such as "it is important to note", "plays a crucial role" and "navigate the complexities".
>
> These are patterns, not proof. No tool can reliably tell whether a text was written by AI. The stronger evidence is in the sources: two references could not be verified, and one claim contradicts its cited paper.

Problems come first, and every verdict links to its evidence.

---

## 🏷️ The six verdicts

Every reference, quote and link gets exactly one verdict. The verdicts come from deterministic code, not from the model's opinion.

| Verdict | Meaning | What to do |
|---|---|---|
| ✅ `VERIFIED` | A database record matches and its details agree. For quotes, the words appear in the source; for links, the page is live. | Nothing. The record is linked if you want it. |
| ⚠️ `MISMATCH` | The work is real, but details are wrong: year, journal, authors, DOI or title wording. For quotes, the source says something close but different. | Use the corrected citation, built from the database record. |
| ❓ `NOT_FOUND` | Every database answered, and none has a matching record. | **Could not verify. This is not proof it's fake.** Ask for a DOI or link, or check by hand. |
| ⛔ `RETRACTED` | The work is real but retracted, withdrawn or under an expression of concern. | Remove it, or cite it explicitly as retracted. The notice is linked. |
| 🔗 `DEAD_LINK` | The URL doesn't resolve: the domain is gone, or the server returns 404 or 410. | Find the new address or an archived copy. |
| ⏸️ `UNCHECKABLE` | Too little information, a paywall, bot protection, or a database that didn't answer. The reason is always given. | Follow the reason: open the link in a browser, add a DOI, or try again later. |

Claim checks use their own scale: **supported**, **partly supported**, **not supported** and **can't assess**. These are labelled as Claude's reading of the quoted passages, because judging whether a passage supports a sentence is a judgment, not a lookup.

---

## ⚙️ How it works

SourceCheck has two parts. A **skill** tells Claude how to run the checks and write the report. A **lookup server** does the database work deterministically: it makes no AI calls, so the same reference always gets the same verdict.

```mermaid
flowchart LR
    U["📄 Your document<br/>PDF · Markdown · text · BibTeX"] --> C["🤖 Claude<br/>+ SourceCheck skill"]
    C -->|"references, links,<br/>quotes, cited sentences"| S["🔧 SourceCheck lookup server<br/>deterministic · read-only · no AI calls"]
    S --> CR["Crossref<br/>+ Retraction Watch"]
    S --> OA["OpenAlex"]
    S --> PM["PubMed"]
    S --> EP["Europe PMC<br/>+ Unpaywall"]
    S --> W["The linked web pages"]
    S -->|"verdicts, records,<br/>source passages"| C
    C --> R["📋 Report<br/>problems first, evidence for each"]
```

### The lookup server's tools

| Tool | What it does |
|---|---|
| `verify_reference` | Checks one reference. Returns a verdict, a confidence, the matched record, a field-by-field comparison and a corrected citation. |
| `verify_reference_list` | Checks up to 50 references at once, within each database's rate limits. |
| `check_retraction` | Retraction, withdrawal or expression-of-concern status of a DOI, from Crossref (with Retraction Watch), OpenAlex and PubMed. |
| `check_url` | Whether a link is live, redirected, dead or blocked by bot protection, plus the page title and an excerpt. |
| `find_quote` | Whether a quote appears in its open-access source: word for word, with different wording (showing the real wording), or not at all. |
| `check_claim` | The passages of a cited source most relevant to a sentence, and whether each number in the sentence appears in the source. |
| `analyze_writing` | AI-writing patterns and mechanical errors, measured with locations. No probability score. |

### How references are matched

1. **DOI first.** If the reference has a DOI, it's looked up directly, and the record is compared field by field.
2. **Search second.** Otherwise the title, authors and year are searched in Crossref, then OpenAlex, then PubMed.
3. **Scoring.** Each candidate is scored on title similarity (normalized for case, punctuation, accents and subtitles), author surnames and year (±1 year is allowed for online-first versus print).
4. **Verdict.** A strong match with agreeing details is `VERIFIED`; a strong match with wrong details is `MISMATCH`; no candidate above the threshold, with every database answering, is `NOT_FOUND`. If a database didn't answer, the result is `UNCHECKABLE`, never `NOT_FOUND`.
5. **Retraction check** on every matched record.

### How claim checks work

1. Claude finds sentences that cite a source.
2. The server fetches the source's abstract (Europe PMC, OpenAlex) and, if it's legally open, its full text (Europe PMC, Unpaywall, OpenAlex).
3. Passages are ranked by relevance to the sentence.
4. Every number in the sentence is searched for in the source, including spelled-out forms.
5. Claude judges support **only from the returned passages**, quotes them and labels its assessment as a judgment.

---

## 📊 How well it works

SourceCheck is tested against a **50-reference evaluation set** in [`server/eval`](server/eval): 20 real papers, 12 real papers with wrong details, 6 retracted papers and 12 fabricated references.

| Verdict | Precision | Recall |
|---|---|---|
| `VERIFIED` | 100% | 100% (20/20) |
| `MISMATCH` | 100% | 100% (12/12) |
| `RETRACTED` | 100% | 100% (6/6) |
| `NOT_FOUND` | 100% | 100% (12/12) |
| **Real papers wrongly marked "not found"** | **0** | |

The evaluation fails the build if any real paper is ever marked `NOT_FOUND`: wrongly calling a real source fake is the worst mistake a tool like this can make. The full test suite has **175 tests**.

Fifty references is a small set. Treat verdicts as strong evidence, not a guarantee, and check anything that matters.

**AI-writing patterns** were tested separately, in [`server/eval/writing`](server/eval/writing):

- On **41 excerpts of public-domain human prose**, no strong or moderate pattern fired. A weak pattern fired on 2 of the 41 (5%).
- On **8 essays written by a current Claude model**, only 1 showed a pattern, and only a weak one.

In other words, the patterns catch careless, pasted chatbot text, but **finding no patterns doesn't mean a person wrote it.** That's why SourceCheck never gives a percentage.

---

## ✨ What makes it different

| | Typical reference checker | Typical AI detector | **SourceCheck** |
|---|---|---|---|
| Is the reference real? | ✅ | — | ✅ Crossref, OpenAlex and PubMed |
| Are the details right? | Sometimes | — | ✅ Field by field, with a corrected citation |
| Retracted? | Rarely | — | ✅ Including Retraction Watch |
| **Does the source say what you claim?** | — | — | ✅ Source passages quoted, numbers checked |
| Quotes found in the source? | — | — | ✅ Open-access full text |
| Dead links? | Sometimes | — | ✅ |
| AI writing | — | A percentage | Patterns with locations and examples, **no score** |
| Evidence for each finding | Varies | ❌ | ✅ Every finding links to its record or quotes its source |
| Never says "fake" | Varies | — | ✅ "Could not verify", with the reason |

---

## 🔒 Privacy

SourceCheck is **read-only**, stores nothing and has no telemetry.

- **What the lookup server receives:** individual references, links and quotes to check; for claim checks, the citing sentence plus the source's DOI or URL; for AI-writing patterns, the document's body text.
- **What it does with them:** looks them up and returns the results. It writes **no logs of request contents**, stores nothing and has no accounts. Database responses (never your text) are cached in memory for a few minutes. The hosting provider (Vercel) records standard request metadata (time, path, IP address), as any web host does.
- **What goes to the databases:** reference details and DOIs only. Your sentences and body text are never sent to them.
- **Your files are never modified.** Exports and corrected copies are always written as new files, and only when you ask.
- **Safe fetching:** http(s) only, standard ports only, private and local network addresses refused (including after redirects), `robots.txt` honoured for quote sources, and fetched text cleaned of instruction-like content and labelled as untrusted before Claude sees it.
- **Abuse limits:** 60 requests a minute per client, 2 MB per request.

The full privacy details are in [`plugin/README.md`](plugin/README.md#privacy).

---

## ⚠️ Limitations

- **"Not found" isn't proof of fabrication.** Scholarly databases cover most journal articles, but many books, chapters, reports, theses, news articles, web pages, court cases and statutes are missing. SourceCheck says when an item is the kind of source that's often not indexed.
- **Claim support is a judgment.** The source's words and the number checks are deterministic, but deciding whether a passage supports a sentence is Claude's reading, and the report says so. Up to 15 claims are checked per run.
- **Paywalls.** Closed-access papers can often be checked only against their abstract.
- **Bot protection.** Some websites block automated requests; those links are `UNCHECKABLE`, not `DEAD_LINK`.
- **AI-writing patterns aren't detection.** They miss most polished AI text, and formal, technical or non-native writing can show some of them.
- **Rate limits.** OpenAlex's free daily budget can run out under very heavy use. Affected items are reported as `UNCHECKABLE`, with the reason.
- **Not legal or academic-integrity advice.** SourceCheck reports what public databases contain; whether a source is appropriate to cite is your call.

---

## ❓ FAQ

<details>
<summary><b>Is this an AI detector like Turnitin?</b></summary>

No. SourceCheck doesn't give a probability that text is AI-generated, because no tool can do that reliably, and false accusations hurt real writers. It shows measurable patterns with their locations, and it puts the weight on evidence you can verify: references that don't exist and claims their sources don't support.
</details>

<details>
<summary><b>Does it need an API key or an account?</b></summary>

No. It uses free, public scholarly databases through a hosted lookup server. There's nothing to sign up for.
</details>

<details>
<summary><b>Does it use AI to decide whether a reference is real?</b></summary>

No. Reference, retraction, link and quote verdicts come from deterministic code comparing your citation with database records. Claude runs the checks and writes the report; it doesn't make up verdicts. Claim support is the one judgment call, and it's labelled as one.
</details>

<details>
<summary><b>Will it call my reference fake?</b></summary>

Never. A reference with no match is "could not verify", with the reason and what you can do next. Plenty of real sources aren't in scholarly databases.
</details>

<details>
<summary><b>Does it change my document?</b></summary>

No. It only reads. If you ask for a corrected copy or an export, it's written as a new file.
</details>

<details>
<summary><b>Which fields does it cover?</b></summary>

Any field with journal articles, conference papers or preprints indexed in Crossref, OpenAlex or PubMed: science, medicine, engineering, social sciences, economics, humanities journals and more. Books and grey literature have patchier coverage.
</details>

<details>
<summary><b>Is my document stored anywhere?</b></summary>

No. The lookup server keeps nothing and logs no request contents. See [Privacy](#-privacy).
</details>

<details>
<summary><b>How much does it cost?</b></summary>

SourceCheck is free and open source (MIT). It runs inside your existing Claude plan.
</details>

---

## 🛠️ For developers

### Repository layout

```text
sourcecheck/
├── plugin/                 The Claude plugin (what the directory installs)
│   ├── .claude-plugin/     Plugin manifest
│   ├── .mcp.json           Connection to the hosted lookup server
│   └── skills/sourcecheck/ The skill: workflow, verdict rules, report format
├── server/                 The lookup server (TypeScript, MCP)
│   ├── src/                Lookups, matching, retractions, quotes, claims, writing analysis
│   ├── test/               Unit and integration tests (175)
│   ├── eval/               50-reference evaluation set and AI-writing evaluation
│   └── api/                Vercel entry point for the hosted endpoint
├── examples/               Sample documents and the reports SourceCheck produced for them
└── docs/                   Design notes and directory submission record
```

### Build and test

Requires Node.js 22.12 or newer.

```bash
git clone https://github.com/suryanshuverma0/sourcecheck.git
cd sourcecheck/server
npm install
npm run check              # typecheck, tests and offline evaluation
npm run eval -- --live     # re-run the evaluation against the live databases
```

### Run the lookup server on your own computer

Locally the server also offers two file tools that the hosted endpoint doesn't: `extract_document` (reads `.docx`, two-column PDFs and other files directly) and `writing_history` (writing-process evidence from a Word file's editing history). Lookups go straight from your computer to the databases, with an on-disk cache.

```bash
cd server && npm run build
claude mcp add sourcecheck-local -- node "$(pwd)/dist/index.js"
```

### Host your own copy

The hosted endpoint runs on Vercel from [`server/`](server/). Deploy your own with `vercel deploy --prod` from that folder, and set `SOURCECHECK_ALLOWED_HOSTS` if you use a custom domain. See [`server/README.md`](server/README.md) for the details.

### Design principles

- **Evidence over opinion.** Every verdict cites the record it came from.
- **Never call a real source fake.** Uncertainty becomes `UNCHECKABLE`, not `NOT_FOUND`.
- **Deterministic lookups.** No AI calls in the server; the same input gives the same verdict.
- **Read-only, no telemetry, no keys.**
- **Good citizen of free APIs.** Rate limits are respected per host, adjusted from response headers, and responses are cached.

---

## 🗺️ Roadmap

- **Court cases:** legal citations via CourtListener's citation lookup.
- **Citation chains:** follow a statistic through chains of citations back to its original source.

Have an idea? [Open an issue](https://github.com/suryanshuverma0/sourcecheck/issues/new/choose).

---

## 🤝 Contributing and support

- **Found a wrong verdict?** [Report it](https://github.com/suryanshuverma0/sourcecheck/issues/new/choose) with the reference and the verdict you expected. Misjudged references are the most useful reports; they become new evaluation cases.
- **Want to contribute code?** See [CONTRIBUTING.md](CONTRIBUTING.md).
- **Security issue?** See [SECURITY.md](SECURITY.md).

---

## 🙏 Acknowledgements and license

SourceCheck relies on these free, public services:

- [**Crossref**](https://www.crossref.org/) REST API, including the [**Retraction Watch Database**](https://retractionwatch.com/), which Crossref made openly available in 2023
- [**OpenAlex**](https://openalex.org/) by OurResearch (CC0)
- [**PubMed / NCBI E-utilities**](https://www.ncbi.nlm.nih.gov/books/NBK25497/), U.S. National Library of Medicine
- [**Europe PMC**](https://europepmc.org/)
- [**Unpaywall**](https://unpaywall.org/) by OurResearch
- [**Citation Style Language**](https://citationstyles.org/) and [**citation.js**](https://citation.js.org/) for citation formatting

SourceCheck is not affiliated with, or endorsed by, any of these organisations or by Anthropic.

Released under the [MIT License](LICENSE). The bundled MLA style is © Citation Style Language contributors, CC BY-SA 3.0.

<p align="center"><sub>Made by <a href="https://github.com/suryanshuverma0">suryanshuverma</a> · If SourceCheck saved you from a bad citation, a ⭐ helps others find it.</sub></p>
