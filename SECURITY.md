# Security policy

## Supported versions

Only the latest release on npm gets fixes. Update with `npx onepeek@latest`.

## Reporting a problem

Please **don't open a public issue**. Report it privately through [GitHub's security advisory form](https://github.com/Rudrasamadhiya/onepeek/security/advisories/new). Include what you found, how to reproduce it, and what could happen.

You'll get a reply within a week. Once it's fixed and released, the advisory is published with credit to you, unless you'd rather stay anonymous.

## What counts

onepeek reads app source code and can record real API responses, so these matter most:

- A built HTML file making network requests it shouldn't (without `--online`).
- Tokens, passwords or secrets ending up in `recording.json` or the built file despite `src/scrub.js`.
- The `record` server being reachable from outside your machine, or accepting writes from other sites.
- Code in a built file escaping its sandbox, or a crafted app making onepeek run code on the developer's machine beyond the app's own Metro config.

## Your own data

Recordings and built files contain what the app showed while you used it. Record with a demo account, and check a file before sharing it publicly. `.onepeek/recording.json` is git-ignored automatically.
