# Extracting references, quotes and links

## Where to look

- The reference list / bibliography / works cited / sources section (usually at the end; in two-column PDFs it may continue across columns and pages — `extract_document` already orders columns).
- Footnotes and endnotes (`.docx` footnotes appear at the end of the extracted text).
- Inline full citations, e.g. "as shown in *Deep learning* (LeCun et al., Nature, 2015)".
- Short in-text citations such as "(Smith, 2020)" or "[12]" point to reference-list entries; check the entry, not the pointer. If an in-text citation has no matching entry, list it as `UNCHECKABLE` with the reason "cited in text but missing from the reference list".

## Parsing common styles

| Style | Example | Fields |
|---|---|---|
| APA | Smith, J., & Lee, K. (2020). Title of paper. *Journal*, 12(3), 45–67. https://doi.org/… | authors, year, title, journal, volume, issue, pages, doi |
| MLA | Smith, John, and Kim Lee. "Title of Paper." *Journal*, vol. 12, no. 3, 2020, pp. 45–67. | same |
| Chicago (author-date) | Smith, John, and Kim Lee. 2020. "Title of Paper." *Journal* 12 (3): 45–67. | same |
| Vancouver / AMA | Smith J, Lee K. Title of paper. J Abbrev. 2020;12(3):45-67. doi:… | authors as `Smith J`; journal may be abbreviated (keep it as written) |
| IEEE | [3] J. Smith and K. Lee, "Title of paper," *Journal*, vol. 12, no. 3, pp. 45–67, 2020. | same |
| Harvard | Smith, J. and Lee, K. (2020) 'Title of paper', *Journal*, 12(3), pp. 45–67. | same |
| Book | Kuhn, T. S. (1962). *The structure of scientific revolutions*. University of Chicago Press. | title = book title; no journal; keep the publisher in `raw` |
| Chapter | Author (Year). Chapter title. In Editor (Ed.), *Book* (pp. x–y). Publisher. | title = chapter title; journal = book title |
| Conference | Author (Year). Title. In *Proceedings of …* (pp. x–y). | journal = proceedings name |
| Preprint | Author (Year). Title. arXiv:1412.6980. | no journal; keep the arXiv id in `raw` |

Tips:

- Put the authors in the order cited. Pass at most the first ten; "et al." is fine to omit.
- `year`: the publication year as an integer. Ignore "n.d." (leave out).
- Keep `raw` exactly as written, including any DOI or URL — the tools read DOIs from it.
- Titles may be in sentence case or title case; pass them as written without quotation marks or italics markers.
- Do not "fix" anything before checking. The point is to check what the document says.

## Sources the databases rarely cover

Court cases, statutes, news articles, blog posts, reports from agencies and NGOs, standards, patents, datasets and many books are often missing from Crossref, OpenAlex and PubMed. Still check them (books and reports are sometimes found), but expect `NOT_FOUND` and say in the report that this kind of source needs a manual check. If such a source has a URL, check the URL with `check_url` — a working official link is useful evidence.

## Quotes

- Pass the quote without the surrounding quotation marks. Keep ellipses (`…` or `...`) and editorial brackets (`[the]`) — the tool handles them.
- A quote needs a source to check against: the DOI of the reference it is attributed to (use `matched.doi` from the reference check) or a URL in the document.
- Quotes from books, interviews or speeches usually have no open-access text; they will come back `UNCHECKABLE`, which is expected.

## Links

- Check each distinct URL once.
- Strip trailing punctuation that is part of the sentence, not the URL.
- `mailto:` and in-page `#anchor` links are not checked.
