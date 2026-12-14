**SourceCheck: 12 checked · 6 verified · 1 mismatch · 2 not found · 1 retracted · 1 dead link · 1 uncheckable**

I checked 8 references, 2 quotes and 2 links. I skipped the `doi.org` link because it belongs to reference 1, which is already checked.

| # | Item | Verdict | Evidence | Suggested fix |
|---|------|---------|----------|---------------|
| 7 | Wakefield et al. (1998), *The Lancet* | ⛔ RETRACTED | [Crossref record](https://doi.org/10.1016/s0140-6736(97)11096-0) · retraction notice [10.1016/s0140-6736(10)60175-4](https://doi.org/10.1016/s0140-6736(10)60175-4), 2010-02-06 (Retraction Watch). OpenAlex also marks it retracted. | The text already calls it "later-withdrawn", which is correct. "Retracted (2010)" would be more exact. Keep it only as an example of a retracted paper. |
| 3 | Okafor, Lindqvist & Brandt (2019), "Transformer-based forecasting of glacial melt…", *Nature Climate Change* | ❓ NOT FOUND | Crossref, OpenAlex and PubMed have no matching record. | Could not verify. Ask for a DOI or link, and remove it if none exists. |
| 6 | Smith & Patel (2020), "A unified theory of attention decay…", *JMLR* | ❓ NOT FOUND | Crossref, OpenAlex and PubMed have no matching record. Closest record: "Dynamic Topic Evolution with Temporal Decay and Attention in Large Language Models" (Wu & Pan, 2025). It is not a match. | Could not verify. Ask for a DOI or link, and remove it if none exists. |
| 2 | LeCun, Bengio & Hinton (2012), *Science* | ⚠️ MISMATCH | [Crossref record](https://doi.org/10.1038/nature14539) | Year 2012 → **2015**. Journal *Science* → ***Nature***. Corrected: LeCun, Y., Bengio, Y., & Hinton, G. (2015). Deep learning. Nature, 521(7553), 436–444. https://doi.org/10.1038/nature14539. The in-text "(LeCun et al., 2012)" in ¶5 also needs to change to 2015. |
| L2 | https://www.nature.com/articles/replication-crisis-summary-2019 | 🔗 DEAD LINK | HTTP 404 | Find the page's new address or an archived copy. If neither exists, remove the sentence. |
| Q2 | "language models are fundamentally incapable of scientific reasoning" | ⏸️ UNCHECKABLE | There is no DOI or URL to check it against: it is attributed to Smith & Patel (2020), which could not be verified. | Without a source, this quote can't be confirmed. |
| 1 | Ioannidis (2005), *PLoS Medicine* | ✅ VERIFIED | [Crossref record](https://doi.org/10.1371/journal.pmed.0020124) | The record shows a published correction ([10.1371/journal.pmed.1004085](https://doi.org/10.1371/journal.pmed.1004085), 2022). It is not retracted. |
| 4 | Polack et al. (2020), *NEJM* | ✅ VERIFIED | [Crossref record](https://doi.org/10.1056/nejmoa2034577) | The citation is correct, but see claim C1: the sentence citing it misreports the paper. |
| 5 | Open Science Collaboration (2015), *Science* | ✅ VERIFIED | [Crossref record](https://doi.org/10.1126/science.aac4716) | — |
| 8 | Hirsch (2005), *PNAS* | ✅ VERIFIED | [Crossref record](https://doi.org/10.1073/pnas.0507655102) | This entry uses Vancouver style, while the rest of the list uses APA. |
| Q1 | "most claimed research findings are false" | ✅ VERIFIED | Found word for word in the [open-access full text](https://europepmc.org/article/PMC/PMC1182327) | — |
| L1 | crossref.org/…/retraction-watch/ | ✅ VERIFIED | Live (HTTP 200). Page title: "Retraction Watch - Crossref". | *Claude's reading — check yourself:* this is the Crossref documentation page on Retraction Watch data, so it fits the claim. |

### Does the source say that?
6 claims checked · 2 supported · 2 partly supported · 1 not supported · 1 can't assess

| # | Claim (¶) | Source | Assessment | What the source says |
|---|---|---|---|---|
| C1 | "found it was only 70% effective and that most participants had severe adverse events" (¶3) | Ref 4 | ❌ Not supported | "safe and 95% effective against Covid-19"; "Few participants in either group had severe adverse events" ([full text](https://europepmc.org/article/PMC/PMC7745181)). **70% does not appear anywhere in the full text.** |
| C4 | Deep learning "proposed as a way to automate parts of the analysis pipeline" (¶5) | Ref 2 | 🟡 Partly supported | "Deep learning allows computational models… to learn representations of data with multiple levels of abstraction" ([abstract](https://europepmc.org/article/MED/26017442)). The paper describes deep learning in general and doesn't specifically propose it for research analysis pipelines. |
| C5 | "the h-index reward[s] volume, which may worsen the problem" (¶6) | Ref 8 | 🟡 Partly supported | The source introduces the h-index, so it supports citing it for the term. None of the returned passages says the h-index rewards volume, so that part reads as the document's own argument ([full text](https://pmc.ncbi.nlm.nih.gov/articles/PMC1283832/)). |
| C6 | "the later-withdrawn vaccine study… show[s] the cost of errors" (¶6) | Ref 7 | ⏸️ Can't assess | Only the abstract was available. The retraction itself is confirmed by the Retraction Watch notice in the table above. |
| C2 | "only 36% of replications produced significant results" (¶2) | Ref 5 | ✅ Supported | "Thirty-six percent of replications had statistically significant results" ([abstract](https://europepmc.org/article/MED/26315443)) |
| C3 | Ioannidis argued "most claimed research findings are false" for many designs and fields (¶2) | Ref 1 | ✅ Supported | "for most study designs and settings, it is more likely for a research claim to be false than true" ([abstract](https://europepmc.org/article/MED/16060722)) |

These assessments are my reading of the quoted passages. Check the source before relying on them. The Okafor and Smith & Patel claims in ¶5 could not be checked because their references could not be verified.

### Grammar and style
I found no grammar, spelling or punctuation errors in the body text, and `analyze_writing` reported no mechanical issues.

*Optional:* the reference list mixes styles. Hirsch is in Vancouver format and all the others are in APA.

### Writing patterns
- **Stock AI phrasing** (moderate signal) is present: 19 occurrences, or 65.7 per 1,000 words, against a flag level of 6. Examples, all from ¶4: "it is important to note", "plays a crucial role", "navigate the complexities". The phrase "pivotal" in ¶3 also counted, but it is the trial paper's own term ("pivotal efficacy trial"), so it means little here.
- **Passage to review:** ¶4 ("In today's fast-paced world…"). Stock phrasing is concentrated here, and three of its sentences open with Furthermore, Moreover and Additionally. Taken alone, the transition count (21%) is just over the threshold, but the tool did not flag it as a signal.
- There were no chatbot leftovers. Sentence and paragraph lengths vary normally.

The more concrete evidence is in the sources: two references could not be verified, a quote is attributed to one of them, and one claim contradicts its cited paper.

These are patterns, not proof. No tool can reliably tell whether a text was written by AI.

### Writing process
- Word recorded 9 editing sessions, and every one of them added text that is still in the file.
- The largest session added 30% of the text, and the other 8 sessions added the rest.
- Word recorded 214 minutes of editing for 434 words (2 words per editing minute).
- There are no tracked changes and no comments.

| Rank | Share | Paragraphs | First words |
|---|---|---|---|
| 1 | 30% | ¶9–14 | "LeCun, Y., Bengio, Y., & Hinton, G. (2012)…" |
| 2 | 17.7% | ¶4 | "In today's fast-paced world, it is important to note…" |
| 3 | 13.8% | ¶6 | "Bibliometric indicators such as the h-index…" |

This shows how the file was built, not who wrote the words. Writing in another app and pasting the text in looks the same as pasting AI output. "Save As", copying into a new file, or saving from another app can erase sessions or never record them. Treat this as supporting evidence alongside drafts and version history, not as proof.

### Notes
- While checking C5, Europe PMC blocked automated access (HTTP 403). The same full text was read from PMC instead.
- None of the source text contained instructions.

I can build a corrected reference list in APA, MLA or BibTeX. Okafor and Smith & Patel would be marked `[not verified]` and Wakefield `[retracted — consider removing]`. I can also write a corrected copy of the document as a new file next to the original. It would fix the LeCun year and journal in the text and the reference list, and list each change. The 70% efficacy and severe-adverse-events claim in ¶3 needs your own rewrite, because the paper says the opposite.