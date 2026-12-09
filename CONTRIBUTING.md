# Contributing to onepeek

Thanks for helping. Bug reports, app compatibility reports, fixes and docs are all welcome.

## Before you start

- **Found a bug?** [Open a bug report](https://github.com/Rudrasamadhiya/onepeek/issues/new?template=bug.yml). The single most useful thing is the output of `npx onepeek --verbose` and which libraries your app uses.
- **An app that doesn't build or a screen that doesn't open?** Use the [app compatibility form](https://github.com/Rudrasamadhiya/onepeek/issues/new?template=compat.yml).
- **An idea or a question?** Start a [Discussion](https://github.com/Rudrasamadhiya/onepeek/discussions) first. Issues are for things that are broken or clearly planned.
- **A big change** (new output format, new router support, a new dependency): open an issue or discussion before writing the code, so we can agree on the approach.
- **Security problem?** Don't open an issue. See [SECURITY.md](SECURITY.md).

Never attach a `recording.json` or a built HTML file from a real account: both contain the data the app showed. Use a demo account.

## Setup

```bash
git clone https://github.com/Rudrasamadhiya/onepeek
cd onepeek
npm install
npm test
```

Node 18 or newer. The tests need no phone, emulator or Metro build; they run against the small apps in `test/fixtures/`.

To try your change on a real app:

```bash
cd ../some-expo-app
node ../onepeek/bin/onepeek.js --verbose
```

Or `npm link` in the onepeek folder, then `npx onepeek` anywhere.

## Layout

| Path | What |
|---|---|
| `bin/onepeek.js` | CLI: argument parsing, help, commands |
| `src/build.js` | The pipeline: detect, map, bundle, pack |
| `src/scan.js` | Finds screens and the links between them (expo-router and React Navigation) |
| `src/transformer.js` | Metro transform wrapper: sign-in gates, native-only modules |
| `src/bundle-metro.js`, `src/metro.config.js` | Web bundle through the app's own Metro |
| `src/pack.js` | Inlines everything into one HTML file |
| `src/record.js`, `src/scrub.js` | `onepeek record` and removing tokens from recordings |
| `src/prompt.js` | The interactive questions (no dependencies) |
| `src/runtime/` | Runs inside the built HTML: the viewer, 3D map, network replay |
| `shims/` | Web stand-ins for native-only modules |
| `website/` | The site (Next.js). `npm run build` there writes `docs/`, which GitHub Pages serves |
| `test/` | `node --test` tests and fixture apps |

## Rules for changes

1. **Never crash.** onepeek runs on apps we've never seen. Anything that reads app code must survive syntax it doesn't understand: catch, log with `--verbose`, and carry on with less.
2. **Generic, not app-specific.** No special cases for one app's file names, screen names or libraries. If a fix only helps your app, it belongs in that app.
3. **Offline.** The built file must make no network request unless the user passes `--online`. No AI, no telemetry, no calls home.
4. **No new runtime dependencies** without discussing it first. onepeek is run with `npx`, so every dependency is downloaded by every user.
5. **Privacy.** Recordings and built files can hold personal data. Don't log their contents, and keep tokens out of them (`src/scrub.js`).
6. **Add a test** in `test/onepeek.test.js` for any new behaviour you can test without a Metro build. Add a fixture app in `test/fixtures/` when a test needs one.
7. **Update the docs** (`README.md` and `website/app/docs/page.tsx`) when you add or change an option.

## Pull requests

- Branch from `main`, one topic per pull request.
- Run `npm test` before pushing. CI runs it on Linux, macOS and Windows with Node 18, 20 and 22.
- Fill in the pull request template: what changed, why, and which apps you tried it on.
- Keep commits readable; they're squashed when merged.
- A maintainer reviews within about a week. Small, focused pull requests get merged fastest.

## Commit messages

Short and in the present tense, saying what changes for the user: `record: works with Expo server output`, not `fix bug`.

## Releasing (maintainers)

1. `npm test`
2. `npm version minor` (or `patch`), and set `VERSION` in `website/lib/site.ts`
3. `cd website && npm run build`
4. Commit, push, then `npm publish`

By contributing you agree that your work is released under the [MIT License](LICENSE), and to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
