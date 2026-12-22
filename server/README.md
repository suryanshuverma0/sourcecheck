# sourcecheck-mcp

The lookup server behind the [SourceCheck](https://github.com/suryanshuverma0/sourcecheck) Claude plugin. It is an MCP server that checks references, retractions, links, quotes and claims against Crossref (including Retraction Watch data), OpenAlex, PubMed, Europe PMC and Unpaywall.

- Deterministic and read-only: no LLM calls, no telemetry, no API keys required.
- Every verdict cites the database record it came from.
- Transports: stdio (default) and Streamable HTTP (`--transport http`, binds to 127.0.0.1, with Host and Origin validation).

## Tools

| Tool | Purpose |
|---|---|
| `verify_reference` | Check one reference; returns a verdict, confidence, matched record, field differences and a corrected citation. |
| `verify_reference_list` | Check up to 50 references with concurrency limits and caching. |
| `check_retraction` | Retraction, withdrawal or expression-of-concern status of a DOI. |
| `check_url` | Whether a link is live, redirected, dead or blocked, plus its title and an excerpt. |
| `find_quote` | Whether a quote appears in its open-access source (exact, approximate or absent). |
| `check_claim` | What a cited source says about a claim: the most relevant passages from its abstract and open-access full text, and whether the claim's numbers appear in it. |
| `analyze_writing` | Local measurement of AI-writing patterns and mechanical errors, with locations. No probability score. |
| `writing_history` | How a local `.docx` was built, from Word's editing-session IDs, editing time and tracked changes (stdio mode only). |
| `extract_document` | Text of a local `.pdf`, `.docx`, `.md`, `.txt` or `.bib` file (stdio mode only). |

Verdicts: `VERIFIED`, `MISMATCH`, `NOT_FOUND`, `RETRACTED`, `DEAD_LINK`, `UNCHECKABLE`.

## Run

Build it once (Node.js 22.12 or newer), then start it over stdio or HTTP:

```bash
npm install && npm run build
node dist/index.js                       # stdio
node dist/index.js --transport http      # http://127.0.0.1:3333/mcp
```

| Environment variable | Default | Purpose |
|---|---|---|
| `SOURCECHECK_CONTACT_EMAIL` | maintainer address | Sent to Crossref, NCBI and Unpaywall per their usage policies |
| `SOURCECHECK_OPENALEX_API_KEY` | none | Optional free key for a higher OpenAlex budget |
| `SOURCECHECK_CACHE` | `true` | On-disk cache of public API responses (memory only in HTTP mode) |
| `SOURCECHECK_CACHE_DIR` | `$CLAUDE_PLUGIN_DATA/cache` or `~/.cache/sourcecheck` | Cache location |

## Running it on your own computer

The same server runs locally over stdio (Node.js 22.12 or newer). Locally it also offers two file tools the hosted endpoint doesn't: `extract_document` (reads `.docx`, two-column PDFs and other files directly) and `writing_history` (writing-process evidence from Word's editing history). Lookups then go straight from your computer to the databases, with an on-disk cache.

```bash
claude mcp add sourcecheck-local -- node "$(pwd)/dist/index.js"   # run from server/ after npm run build
```

This is separate from the SourceCheck plugin in the Claude directory, which uses only the hosted endpoint.

## Hosted deployment

The public endpoint `https://sourcecheck-ten.vercel.app/mcp` runs this code on Vercel: `api/mcp.js` wraps `src/httpApp.ts`, and `vercel.json` routes `/`, `/health` and `/mcp` to it. Each request gets a fresh, stateless MCP server. The file tools (`extract_document`, `writing_history`) are not offered over HTTP. The endpoint checks Host and Origin headers, limits each client to 60 requests a minute and caps requests at 2 MB, and it logs nothing about request contents. To deploy your own copy, run `vercel deploy --prod` from `server/`; set `SOURCECHECK_ALLOWED_HOSTS` if you add a custom domain.

## Development

```bash
npm install
npm run check            # tsc + vitest + offline evaluation
npm run eval -- --live   # evaluation against the live APIs (re-records fixtures)
```

`npm run eval:writing` measures how often the AI-writing patterns fire on public-domain human prose and on essays from a current AI model (see `eval/writing/README.md`).

The evaluation set (`eval/references.jsonl`) has 50 references: 20 real, 12 real with wrong details, 6 retracted and 12 fabricated. The evaluation prints precision and recall for `NOT_FOUND` and `MISMATCH`, and fails if any real paper is marked `NOT_FOUND`.

## License

MIT. The bundled MLA CSL style (`styles/modern-language-association.csl`) is © Citation Style Language contributors, CC BY-SA 3.0.
