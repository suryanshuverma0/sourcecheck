# Security policy

## Reporting a vulnerability

Please **don't** open a public issue for security problems. Report them privately through [GitHub's private vulnerability reporting](https://github.com/suryanshuverma0/sourcecheck/security/advisories/new), or by email to suryanshuverma.dev@gmail.com.

Include what you found, how to reproduce it, and what an attacker could do with it. You'll get a reply within a few days.

## What's in scope

- The hosted lookup server at `sourcecheck-ten.vercel.app` and its code in [`server/`](server/), for example: bypassing the Host and Origin checks, reaching private or local network addresses through `check_url` or `find_quote` (server-side request forgery), getting request contents logged or stored, or getting around the rate limits.
- Prompt injection: fetched web pages or database records that get Claude to follow instructions despite the server's labelling and cleaning of untrusted text.
- The plugin in [`plugin/`](plugin/).

## What's out of scope

- Problems in the third-party databases SourceCheck queries (Crossref, OpenAlex, PubMed, Europe PMC, Unpaywall). Please report those to the services themselves.
- Denial of service through sheer request volume.

## Built-in protections

The server is read-only and stores nothing. It fetches only over http(s) on standard ports, refuses private and local network addresses (including after redirects), validates Host and Origin headers, caps requests at 2 MB, rate-limits each client, and labels all fetched text as untrusted data.
