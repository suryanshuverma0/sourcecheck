# Verdicts

Use exactly these six verdicts. Each comes from a tool; do not upgrade or downgrade one on your own judgment. If you disagree with a verdict (for example, the matched record looks like a different edition), keep the verdict and add your observation in the fix column.

| Verdict | Meaning | What to tell the user |
|---|---|---|
| `VERIFIED` | A database record matches the citation and its details agree (minor differences such as a one-year online/print gap may be listed). For links: the link works. For quotes: the words appear in the source. | It checks out; cite the record. Mention minor differences. |
| `MISMATCH` | The work is real, but details are wrong (year off by 2+, wrong journal, wrong first author, wrong DOI, title wording). For quotes: the source says something close but different. | Show each wrong field and the corrected citation from the tool. For quotes, show the real wording. |
| `NOT_FOUND` | Every database answered and none has a matching record. For quotes: not in the retrieved full text. | "Could not verify." Give the tool's reason. Suggest asking for a DOI/link or checking by hand; books, reports, legal and web sources are often not indexed. Never say "fake". |
| `RETRACTED` | The work is real but retracted, withdrawn, or under an expression of concern (from Crossref/Retraction Watch, OpenAlex or PubMed). | Say which (retraction, withdrawal or expression of concern), link the notice, and suggest removing it or citing it explicitly as retracted. |
| `DEAD_LINK` | The URL does not resolve: the domain does not exist, the server says 404/410, or the page says "not found". | Suggest finding the new address or an archived copy. |
| `UNCHECKABLE` | Not enough information, the source is paywalled or blocks automated access, or a database was unreachable. | Give the reason and what the user can do (re-run later, open the link in a browser, check the publisher's version). |

## Confidence

`confidence` (0–1) is how sure the tool is that the matched record is the cited work. Mention it only for `VERIFIED`, `MISMATCH` or `RETRACTED` items, and only when it is below 0.8, as "low-confidence match". Never show a confidence on `NOT_FOUND` or `UNCHECKABLE` items; there is no match for it to describe.

## Retraction details

`retraction.status` can be `retracted`, `withdrawn`, `expression_of_concern`, `corrected` or `none`. A correction alone is not a problem: report the item as `VERIFIED` and mention the correction in the fix column.
