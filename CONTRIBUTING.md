# Contributing to SourceCheck

Thanks for helping make citations more trustworthy. Contributions of every size are welcome, from a single misjudged reference to a new data source.

## The most useful contribution: a misjudged reference

If SourceCheck gave a wrong verdict, [open a "Wrong verdict" issue](https://github.com/suryanshuverma0/sourcecheck/issues/new?template=wrong-verdict.yml). Include:

- the reference exactly as it appeared in your document;
- the verdict SourceCheck gave;
- the verdict you expected, and why (a DOI or a link to the real record helps most).

Confirmed cases are added to the evaluation set in [`server/eval/references.jsonl`](server/eval/references.jsonl), so the same mistake can't come back.

## Setting up

You need Node.js 22.12 or newer.

```bash
git clone https://github.com/suryanshuverma0/sourcecheck.git
cd sourcecheck/server
npm install
npm run check
```

`npm run check` runs the type checker, the tests and the offline evaluation. The evaluation replays recorded database responses, so it needs no network. To re-run it against the live databases (and re-record the responses), use `npm run eval -- --live`.

## Where things live

| Area | Folder |
|---|---|
| Reference matching and scoring | `server/src/match/` |
| Database clients (Crossref, OpenAlex, PubMed, Europe PMC, Unpaywall) | `server/src/sources/` |
| MCP tool definitions | `server/src/server.ts` |
| Hosted HTTP endpoint | `server/src/httpApp.ts`, `server/api/mcp.js` |
| The skill Claude follows | `plugin/skills/sourcecheck/` |
| Tests | `server/test/` |
| Evaluation sets | `server/eval/` |

## Rules for changes

1. **Never mark a real paper `NOT_FOUND`.** The evaluation fails if any real paper gets that verdict. When in doubt, return `UNCHECKABLE` with a reason.
2. **Keep the server deterministic.** No AI model calls, no randomness in verdicts.
3. **Keep it read-only.** No writes to the user's files, no telemetry, no storage of request contents.
4. **Respect the free APIs.** Stay within each service's published rate limits and cache responses.
5. **Add a test** for every bug fix and every new behaviour. For matching changes, add an evaluation case too.
6. **Plugin text is checked by the Claude plugin directory.** Files in `plugin/` must not contain install steps, shell commands, package-manager names or settings-file names. Put developer instructions in this file, the top-level README or `server/README.md` instead.

## Pull requests

- Keep each pull request to one change, and say what it fixes and how you tested it.
- Make sure `npm run check` passes.
- For changes to verdicts or matching, include the evaluation output before and after.

## Code of conduct

Be kind and assume good faith. Harassment of any kind isn't tolerated.
