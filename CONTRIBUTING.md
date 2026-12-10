# Contributing to onepeek

Thanks for helping. Bug reports, app compatibility reports, fixes and docs are all welcome.

onepeek comes in three parts, one per platform, in one repository:

| Folder | Platform | Written in | Published to |
|---|---|---|---|
| `/` (`bin/`, `src/`) | React Native and Expo | JavaScript (Node) | [npm](https://www.npmjs.com/package/onepeek) |
| `flutter/` | Flutter | Dart | [pub.dev](https://pub.dev/packages/onepeek) |
| `kotlin/` | Android (Kotlin and Java) | Kotlin, Gradle plugin | Gradle Plugin Portal (soon) |

All three write the same kind of file and share one viewer, `src/runtime/` (the phone, the 3D map, the live app).

## Before you start

- **Found a bug?** [Open a bug report](https://github.com/Rudrasamadhiya/onepeek/issues/new?template=bug.yml). The most useful thing is the terminal output (`--verbose` on npm) and which libraries your app uses.
- **An app that doesn't build or a screen that doesn't open?** Use the [app compatibility form](https://github.com/Rudrasamadhiya/onepeek/issues/new?template=compat.yml).
- **An idea or a question?** Start a [Discussion](https://github.com/Rudrasamadhiya/onepeek/discussions) first. Issues are for things that are broken or clearly planned.
- **A big change** (new output format, a new platform, a new dependency): open an issue or discussion before writing the code, so we can agree on the approach.
- **Security problem?** Don't open an issue. See [SECURITY.md](SECURITY.md).

Never attach a `recording.json` or a built HTML file from a real account: both contain what the app showed. Use a demo account.

## Setup

```bash
git clone https://github.com/Rudrasamadhiya/onepeek
cd onepeek
```

Then the part you're working on. None of the tests need a phone or an emulator.

**React Native and Expo** (Node 18 or newer):

```bash
npm install
npm test
node bin/onepeek.js --verbose      # in an app folder: cd ../some-expo-app && node ../onepeek/bin/onepeek.js
```

**Flutter** (Flutter 3.22 or newer, and Chrome or Edge):

```bash
cd flutter
dart pub get
dart test
dart run bin/onepeek.dart fixtures/bean_there   # build the sample app
```

**Android** (JDK 17 and the Android SDK):

```bash
cd kotlin
./gradlew test                                  # core, plugin and runner tests
./gradlew :gradle-plugin:publishToMavenLocal    # then use it in an app from mavenLocal()
```

The sample apps are `flutter/fixtures/bean_there`, `kotlin/fixtures/compose-shop` (Jetpack Compose) and `kotlin/fixtures/notes-java` (Java, XML layouts).

## Layout

| Path | What |
|---|---|
| `bin/onepeek.js` | npm CLI: arguments, help, commands |
| `src/build.js` | The React Native pipeline: detect, map, bundle, pack |
| `src/scan.js` | Finds screens and the links between them (expo-router and React Navigation) |
| `src/transformer.js`, `src/bundle-metro.js`, `src/metro.config.js` | Web bundle through the app's own Metro |
| `src/pack.js` | Inlines everything into one HTML file |
| `src/record.js`, `src/scrub.js` | `onepeek record`, and removing tokens from recordings |
| `src/handoff.js` | Run in a Flutter or Android app, says so and offers the right onepeek |
| `src/runtime/` | The viewer, shared by all three: runs inside the built HTML file |
| `shims/` | Web stand-ins for native-only React Native modules |
| `flutter/lib/src/` | Flutter: `cli.dart`, `browser.dart` (hidden Chrome), `crawler.dart` (walks the screens), `clone.dart` (packs the running app), `packer.dart` |
| `flutter/lib/src/viewer.g.dart` | The viewer, generated from `src/runtime/` by `dart run tool/embed_viewer.dart` |
| `kotlin/core/` | Android: the crawler and packer, shared by both modes |
| `kotlin/android-runner/` | Runs the app on the computer with Robolectric (no phone) |
| `kotlin/gradle-plugin/` | The Gradle plugin: `./gradlew onepeek` and `onepeekRecord` |
| `website/` | The site (Next.js). `npm run build` there writes `docs/`, which GitHub Pages serves |
| `PLATFORMS.md` | Which platforms are done and what's next |

## Rules for changes

1. **Never crash.** onepeek runs on apps we've never seen. Anything that reads app code or screens must survive what it doesn't understand: catch, say so, and carry on with less.
2. **Generic, not app-specific.** No special cases for one app's file names, screen names or libraries. If a fix only helps one app, it belongs in that app.
3. **Offline.** The built file makes no network request unless the user asks for it. No AI, no telemetry, no calls home.
4. **No new runtime dependencies** without discussing it first. Every user downloads every dependency.
5. **Privacy.** Recordings and built files can hold personal data. Don't log their contents, and keep tokens out of them.
6. **Clean up.** Temporary folders and processes are removed when a run ends, also when it fails or is stopped.
7. **Add a test** for new behaviour that can be tested without a phone or a real build.
8. **Change the viewer once.** Edit `src/runtime/`, then run `dart run tool/embed_viewer.dart` in `flutter/` so the Flutter version gets it too.
9. **Update the docs** (the README of that part, and `website/app/docs/page.tsx`) when you add or change an option.

## Pull requests

- Branch from `main`, one topic per pull request. `main` is protected: changes go in through pull requests.
- Run the tests of the part you changed. CI runs all three on every pull request (npm on Linux, macOS and Windows with Node 18, 20 and 22; Flutter; Android).
- Fill in the pull request template: what changed, why, and which apps you tried it on.
- Keep commits readable; they're squashed when merged.
- A maintainer reviews within about a week. Small, focused pull requests get merged fastest.

## Commit messages

Short and in the present tense, saying what changes for the user: `record: works with Expo server output`, not `fix bug`. Start with the part when it's only one: `flutter: swipe through welcome tours`.

## Releasing (maintainers)

**npm:** `npm test`, `npm version minor` (or `patch`), set `VERSION` in `website/lib/site.ts`, `cd website && npm run build`, commit, push, `npm publish`.

**pub.dev:** in `flutter/`, set the version in `pubspec.yaml` and `lib/src/cli.dart`, add it to `CHANGELOG.md`, `dart test`, `dart pub publish`. Set `PUB_VERSION` in `website/lib/site.ts`.

By contributing you agree that your work is released under the [MIT License](LICENSE), and to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
