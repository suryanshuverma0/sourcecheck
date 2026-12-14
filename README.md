# SourceCheck

Check that the citations, quotes and links in a document are real before you send or publish it.

This repository contains:

| Folder | What it is |
|---|---|
| [`plugin/`](plugin/) | The Claude plugin: manifest, MCP configuration and the `sourcecheck` skill. **Start with [plugin/README.md](plugin/README.md).** |
| [`server/`](server/) | `sourcecheck-mcp`, the read-only lookup server (TypeScript, MCP over stdio and Streamable HTTP), with its tests and the evaluation set. |
| [`examples/`](examples/) | Sample documents and the reports SourceCheck produced for them. |
| [`PLAN.md`](PLAN.md) | Design notes: architecture, tool schemas and verdict logic. |
| [`SUBMISSION.md`](SUBMISSION.md) | Checklist for the Claude plugin directory. |

## Install

```
/plugin marketplace add suryanshuverma0/sourcecheck
/plugin install sourcecheck@sourcecheck
```

Then run `/sourcecheck:sourcecheck path/to/document.docx`, or ask Claude to "check the sources in" a document.

## Develop

```bash
cd server
npm install
npm run check    # typecheck, 168 tests, offline evaluation
npm run eval -- --live   # re-run the evaluation against the real APIs
```

## License

MIT
