# onepeek for Flutter

Turn your Flutter app into **one HTML file** that runs your real app: every widget, scroll, animation and text field, in any browser, offline. Next to it, a 3D map of every screen that follows along as you tap. Send it in a chat, attach it to a PR, put it on a website. Whoever opens it needs nothing installed.

**No phone, no emulator.** onepeek builds your app for the web, opens it in Chrome or Edge on your computer (hidden), fills in forms, taps every button it can reach, and packs what it saw into one file.

## Install

```bash
dart pub global activate onepeek
```

## Use

In your Flutter project:

```bash
onepeek
```

It writes `build/onepeek/<app>.html`.

```bash
onepeek --input email=me@test.dev --input password=demo1234   # what to type into sign-in fields
onepeek --max-screens 30 --minutes 5                           # a quicker first pass
onepeek --web-dir build/web                                    # skip the build, use this one
onepeek --show                                                 # watch the browser while it works
```

`onepeek --help` lists every option.

## What it needs

- Flutter, with web support in the project. If `flutter build web` doesn't work yet, add it once with `flutter create --platforms web .`.
- Chrome or Edge (found automatically; or `--chrome <path>`, or `CHROME_EXECUTABLE`).

## How it works

1. `flutter build web`, then serves the build on `127.0.0.1`.
2. Opens it in a hidden browser and turns on Flutter's accessibility tree, which lists every text, button and field on screen.
3. Taps every button, breadth first, and swipes through pages that have none (welcome tours). A screen it hasn't seen gets a screenshot; one it has seen becomes a connection. To try the next button it goes back, or reloads and replays the taps that led there.
4. Fills empty fields with demo values (email, phone, OTP, name…) so sign-in and forms move on.
5. Packs your real app (the web build, the CanvasKit engine and the Roboto font, gzipped) into one HTML file, with a screenshot of every screen and the 3D map. The phone in the file runs the app; the map lights up the screen you're on, and opens any screen's screenshot.

The file is about 5 MB plus your app's own images and fonts. `--screenshots-only` leaves the running app out (about 0.3 MB): then the screens are screenshots with tappable buttons.

**Safe by default:** it never taps anything labelled pay, buy, place order, send, post, share, delete, remove or log out, and never types a password unless you give one. Use a test account.

**Limits:** plugins with no web version (camera, Bluetooth, some payment SDKs) can't run in the browser, so those screens may be missing or empty. Links out of the app (url_launcher) are shown as "opens the browser". Network calls go out from your computer.

onepeek works offline, uses no AI and needs no account. Nothing leaves your machine.

Also for [React Native / Expo](https://www.npmjs.com/package/onepeek) (`npx onepeek`) and [Android, Kotlin and Java](https://github.com/Rudrasamadhiya/onepeek/tree/main/kotlin) (`./gradlew onepeek`).
