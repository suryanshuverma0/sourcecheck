# Judging claim support

`check_claim` returns the source's own words: the most relevant `passages` (from the abstract and, where it is legally open, the full text), plus `numbers`, which says whether each number in the claim appears in the source. You judge support from those passages. Label your judgment as yours, and quote the passage it rests on.

## Labels

| Label | When |
|---|---|
| ✅ **Supported** | A passage states what the claim says. Paraphrase is fine; any numbers in the claim appear in the source with the same meaning. |
| 🟡 **Partly supported** | The source says something related but narrower, weaker, or with different numbers, population or conditions. Examples: the claim says "cures" and the source says "reduced symptoms"; the claim generalises from a study of one group; the claim states one number and the source gives a different one. |
| ❌ **Not supported** | The passages contradict the claim, or the full text was searched and contains nothing like it. Also use this when a number in the claim is absent from the full text and the source gives a different figure for the same thing. |
| ⏸️ **Can't assess** | `status: "unavailable"`, or only the abstract was available (`scope: "abstract"`) and it neither states nor contradicts the claim. Absence from an abstract is not evidence against a claim. |

Be strict about "Supported": the passage must actually say it. Matching words are not enough. When in doubt, choose "Partly supported" and explain the gap.

## Report format

Add a heading **Does the source say that?** with a line such as "12 claims checked · 8 supported · 2 partly · 1 not supported · 1 can't assess". Then add one row per claim, problems first:

| # | Claim (¶) | Source | Assessment | What the source says |
|---|---|---|---|---|
| C2 | "Vaccinating nurses cut flu by 80%" (¶4) | Ref 7 | ❌ Not supported | The source reports a reduction "by 42 percent" ([abstract](https://europepmc.org/article/MED/123)). 80% does not appear. |

- **What the source says** is a short direct quote (under 40 words) from a returned passage, in quotation marks, with a link to `retrieved_from`. Never quote anything the tool did not return.
- Add one line under the table: "Assessments are Claude's reading of the quoted passages; check the source before relying on them."
- If `numbers` shows a number not found and the scope included full text, say so explicitly. That is the most common way a real paper gets misrepresented.
