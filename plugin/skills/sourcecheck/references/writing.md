# Grammar and writing patterns

## Grammar and style (Claude's own proofreading)

Report:
- spelling mistakes and typos
- grammar: subject–verb agreement, tense consistency, articles, sentence fragments, run-on sentences
- punctuation that changes or blurs meaning
- wrong words ("affect/effect", "their/there", "principle/principal")
- inconsistent names, terms, numbers or spelling variants (US/UK)
- the `mechanical_issues` from `analyze_writing`: repeated words, unbalanced brackets or quotes, mixed spelling

Do not report:
- the author's style choices, such as sentence length, the passive voice or starting with "And"
- the wording of direct quotations or of the reference list
- anything you are not sure is an error. If something is only "could be clearer", leave it out, or list at most three such points under "Optional".

Format, one row per error, in document order:

| Where | Original | Suggested | Why |
|---|---|---|---|
| ¶3 | "the data shows" | "the data show" | *Data* is plural in formal writing (optional in everyday use). |

"Where" is a paragraph number (¶) or a section heading. For more than 30 errors, show the 30 most important and give the count of the rest by type.

## AI-writing patterns (from `analyze_writing`)

Report under a heading **Writing patterns**, in this order:

1. **Every signal with `present: true`**: its label and strength, its `measure`, and up to three examples with paragraph numbers. Use the tool's own explanation.
2. **`passages_to_review`**: the paragraphs where several signals cluster.
3. **If nothing is present**, say exactly: "No AI-writing patterns were found. This does not show that a person wrote the text: current AI models often write without these patterns."
4. **Always**: one sentence that these are patterns, not proof, and that no tool can reliably determine whether a text was written by AI.

Concrete evidence carries more weight than style patterns. If references were not found, or quotes did not match their sources, mention it here as well: made-up references are the most concrete sign of unedited AI output.

Rules:
- Never give a percentage, a probability, a "likely AI" verdict or an overall rating, even if the user asks. Explain why: no method is reliable, and false accusations harm people. Non-native writers, formal or technical writing, and text polished with grammar tools are flagged more often.
- `chatbot_artifacts` inside a quotation or an example (for instance, an essay about chatbots that quotes "As an AI language model") is not a signal; say so.
- If `reliable` is false, say that the text is too short for style patterns, and report only chatbot leftovers.

## Writing process (from `writing_history`, .docx only)

Report under a heading **Writing process**:

1. The `observations`, as written: number of editing sessions, the largest session's share, any long single-session stretches, editing minutes and words per minute, and tracked changes.
2. A short table of the top sessions (rank, share, paragraphs, first words) when there are 3 or more.
3. **Always**, all the `caveats` in one short paragraph. Writing elsewhere and pasting looks identical to pasting AI output. New files, "Save As" and other apps erase or never record sessions. This is supporting evidence, not proof.

When both sections ran, connect them. If a paragraph listed in `passages_to_review` makes up most of one session in `sessions.top` (same ¶ range), say so and give that session's `order_in_file`, for example "¶4, the paragraph with dense stock phrasing, was added whole in session 9 of 9". Describe it; don't interpret it.

Rules:
- If `history_available` is false, give the tool's explanation and suggest where the real history lives (for example, Google Docs version history, or OneDrive/SharePoint version history).
- Do not say the history shows the text is, or isn't, AI-written or the user's own work. Describe what the file records.
- Do not show the user names from the metadata unless the user asks. Mention only that they differ, when `observations` says so.
- When the user wants to **show** they wrote the document (for example, after an AI-detector accusation), add a short list of what makes a strong case: this history, earlier drafts and notes, version history in the cloud app, sources they actually read (backed by the sources and claims sections), and an offer to discuss the work in person.
