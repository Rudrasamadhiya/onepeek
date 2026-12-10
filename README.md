<p align="center">
  <a href="https://rudrasamadhiya.github.io/onepeek/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Rudrasamadhiya/onepeek/main/.github/assets/banner-dark.svg">
      <img alt="onepeek: your whole React Native or Flutter app in one HTML file" src="https://raw.githubusercontent.com/Rudrasamadhiya/onepeek/main/.github/assets/banner-light.svg" width="100%">
    </picture>
  </a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/onepeek"><img alt="npm version" src="https://img.shields.io/npm/v/onepeek?style=flat-square&labelColor=0d0c0b&color=ff6b3d"></a>
  <a href="https://pub.dev/packages/onepeek"><img alt="pub.dev version" src="https://img.shields.io/pub/v/onepeek?style=flat-square&labelColor=0d0c0b&color=47c5fb&label=pub.dev"></a>
  <a href="https://www.npmjs.com/package/onepeek"><img alt="npm downloads" src="https://img.shields.io/npm/dm/onepeek?style=flat-square&labelColor=0d0c0b&color=ffb547"></a>
  <a href="https://github.com/Rudrasamadhiya/onepeek/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Rudrasamadhiya/onepeek/ci.yml?branch=main&style=flat-square&labelColor=0d0c0b&label=CI"></a>
  <a href="https://www.npmjs.com/package/onepeek"><img alt="node" src="https://img.shields.io/node/v/onepeek?style=flat-square&labelColor=0d0c0b&color=a8a097"></a>
  <img alt="macOS | Linux | Windows" src="https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-a8a097?style=flat-square&labelColor=0d0c0b">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/npm/l/onepeek?style=flat-square&labelColor=0d0c0b&color=ff6b3d"></a>
</p>

<p align="center">
  <a href="https://rudrasamadhiya.github.io/onepeek/"><b>Website</b></a> ·
  <a href="https://rudrasamadhiya.github.io/onepeek/demo/instant-kirana-map.html"><b>Live demo</b></a> ·
  <a href="https://rudrasamadhiya.github.io/onepeek/docs/"><b>Docs</b></a> ·
  <a href="https://github.com/Rudrasamadhiya/onepeek/discussions"><b>Discussions</b></a> ·
  <a href="CONTRIBUTING.md"><b>Contributing</b></a>
</p>

<p align="center">
  <a href="https://rudrasamadhiya.github.io/onepeek/video/"><img src="https://raw.githubusercontent.com/Rudrasamadhiya/onepeek/main/website/public/video/preview.gif" width="720" alt="onepeek in 6 seconds: the real Instant Kirana app, signed in and shopping, from one HTML file. Click to watch the full video."></a>
</p>

<p align="center"><a href="https://rudrasamadhiya.github.io/onepeek/video/"><b>▶ Watch the video (1:06)</b></a></p>

---

**onepeek** turns any React Native, Expo or **Flutter** app into **one HTML file**. Send it in a chat or an email; whoever opens it taps through your real screens, with your real animations and your real data, in any browser, on a phone or a laptop. No APK, no TestFlight, no Expo Go, no install, no account.

```bash
npm i -g onepeek     # install once (Flutter: dart pub global activate onepeek)
onepeek              # build, in your app folder
onepeek record       # add real data, once
```

Run it in your app folder and you get `your-app.html`. Trying it out? `npx onepeek` works without installing.

> *"Here's the app, tap around."* Your client, your designer or your friend opens one file and sees the actual thing.

<p align="center">
  <a href="https://rudrasamadhiya.github.io/onepeek/demo/instant-kirana-map.html"><b>▶ Open the live demo</b></a>: Instant Kirana, a real Expo app, as one onepeek file.
</p>

## Table of contents

- [Why onepeek](#why-onepeek)
- [Quick start](#quick-start)
- [Flutter](#flutter)
- [What's in the file](#whats-in-the-file)
- [Commands](#commands)
- [Choosing the file](#choosing-the-file)
- [Real data with `record`](#real-data-with-record)
- [What you see while it builds](#what-you-see-while-it-builds)
- [When the app has problems](#when-the-app-has-problems)
- [Data sources](#data-sources)
- [How it works](#how-it-works)
- [Common questions](#common-questions)
- [Requirements and limits](#requirements-and-limits)
- [Contributing](#contributing)
- [License](#license)

## Why onepeek

| Sharing an app today | With onepeek |
| --- | --- |
| Build an APK, send 80 MB, "allow unknown sources" | Send one HTML file |
| TestFlight invites, iPhone only, review wait | Opens on any phone or laptop |
| Expo Go plus the same Wi-Fi plus a dev server running | Works offline, nothing running |
| A screen recording nobody can tap | The real app, every button works |
| Figma mock that drifted from the code | Built from your code, never out of date |

- **Your real code.** Your app runs through `react-native-web`; nothing is redrawn or approximated.
- **Never crashes.** A broken file, a missing import or a native-only package is reported and worked around. The other screens still build.
- **Offline and private.** No AI, no server, no telemetry. The file makes no network request unless you ask it to.
- **Any app.** Expo (any SDK) or bare React Native, expo-router or React Navigation, JavaScript or TypeScript.

## Quick start

```bash
npm i -g onepeek
cd my-app
onepeek
```

1. **Install** once with `npm i -g onepeek` (Node 18+), or put `npx` in front of every command instead.
2. **Build.** Run `onepeek` in the app folder. It asks whether you want the app with its 3D map, the app alone, or both as two files.
3. **Record real data (once).** If the app has a sign-in screen and nothing is recorded yet, onepeek offers to record a demo session first. Sign in with a demo account, visit a few screens, click **Save & build**. Later, `onepeek record` records again.
4. **Send the file.** It opens in Chrome, Safari or Firefox, on a phone or a laptop.

## Flutter

```bash
dart pub global activate onepeek     # install once
onepeek                              # build, in your Flutter project
onepeek --input email=demo@test.dev --input password=demo1234   # if the app signs in
```

onepeek for Flutter builds the app for the web, walks every screen in a hidden Chrome or Edge, and writes one file where your real app runs next to a 3D map that follows it. No phone or emulator. More in [flutter/README.md](flutter/README.md).

**Ran the wrong one?** The npm onepeek, run in a Flutter app, says so and offers to run the Flutter version with the same options (`y` / `n`). The Flutter one does the same in a React Native app. Android (Kotlin and Java) is coming soon as a Gradle plugin; see [PLATFORMS.md](PLATFORMS.md).

## What's in the file

- **The real UI.** Layouts, fonts, icons, images, Reanimated, Skia and launch animations behave the same as in the app.
- **A 3D map of the app.** Every screen is a node and every button that leads somewhere is an arrow. Drag to orbit; click a screen to open it on the phone.
- **"Buttons on this screen".** For the screen you're on: every button and where it goes, plus the screens that lead here.
- **Sign-in is bypassed.** Every screen is reachable. With Firebase Auth any email, password or OTP signs you in; with your own API, sign-in and other requests (placing an order, say) replay what you recorded, whatever is typed.
- **Real data, offline.** Recorded responses are replayed; the app thinks it's online.
- **Its dialogs work.** `Alert.alert` messages appear as real dialogs with the app's own buttons.
- **Self-contained.** Scripts, images, fonts and the Skia engine are compressed into the file.

## Commands

```bash
npx onepeek                 # build <app-name>.html from the app in this folder
npx onepeek record          # sign in once with a demo account; real data goes into the file
npx onepeek map             # print every screen and the buttons that link them
npx onepeek serve app.html  # open a built file on http://localhost
```

| Option | What it does |
|---|---|
| `--out <file>` | Output file (default `<app-name>.html`) |
| `--output <kind>` | `map`: preview + 3D map in one file · `app`: preview only · `both`: `<app>.html` (preview) and `<app>-map.html` (with map). Asked when not given |
| `--start <path>` | Screen to open first (default `/`) |
| `--signed-in` | Start already signed in as the recorded or demo user |
| `--data <file\|none>` | Recording to embed (default `.onepeek/recording.json`) |
| `--record` / `--no-record` | App signs in and nothing is recorded: record first / don't ask |
| `--online` | Let requests that weren't recorded reach the network |
| `--stub <module>` | Treat a native-only module as a no-op (repeatable) |
| `--all-assets` | Keep icon fonts the app doesn't seem to use |
| `--accent <#hex>` | Viewer accent colour |
| `--project <dir>` | App folder (default: current folder) |
| `--verbose`, `--clear`, `--no-minify` | Debugging |
## Choosing the file

When you build, onepeek asks what to make (arrow keys, then Enter):

```
? What should onepeek make?
  ❯ Preview + 3D map, one file
    Preview only
    Both, as two files
```

Pass `--output map`, `--output app` or `--output both` to skip the question. With no terminal to ask in (CI, scripts) it makes the first kind.

To put a file on your own page, embed it in an `<iframe>` and add `#embed` to its address (`app.html#embed`): its floating buttons are hidden.
## Real data with `record`

When the app has a sign-in screen and nothing has been recorded yet, `npx onepeek` asks before it builds:

```
? The app signs in (Login) and has no recorded data yet. Record a demo session first?
  ❯ Yes, record real data
    No, build now
```

Once a recording exists it stops asking. `--record` / `--no-record` answer up front; scripts and CI are never asked and never record. To record again, run it yourself:

```bash
npx onepeek record
```

1. Open `http://localhost:8099` and sign in with a **demo account**.
2. Visit the screens you want people to see.
3. Click **Save & build**.

onepeek saves `.onepeek/recording.json` (and git-ignores it) and rebuilds the HTML. In the file:

- **REST / GraphQL:** `fetch` and `XMLHttpRequest` responses are replayed. Unrecorded requests fail as if offline.
- **Firebase:** Firestore reads (`getDoc`, `getDocs`, `onSnapshot`, counts) are answered from the recording. Writes work in memory for the session. Auth signs in as the recorded user with any credentials, including phone OTP and Google.
- **App storage:** AsyncStorage/localStorage values (onboarding flags, settings) are restored.

> ⚠️ Everything you see during `record` ends up in the file you share. Use a demo account.
## What you see while it builds

```
✓ 37 screens, 64 connections (expo-router)
✓ 111 components · 7 layouts · 37 screens · 88 hooks & code (.js .jsx .ts .tsx)
✓ Data: Supabase · AsyncStorage
⠹ Building     ███████████░░░░░░░░░  56%  1,204/2,150 files · 0:41
  Components   ███████████████████░  104/111  LiquidTabBar.tsx
  Layouts      ████████████████████    7/7    ✓
  Screens      ████████░░░░░░░░░░░░   15/37   ✓ Home  ✓ Streak  ✓ Unit
  Hooks & code ████████████████░░░░   70/88
  → src/app/(tabs)/profile.tsx
```

Before anything is built, every file is mapped: what it is (screen, layout, component, hook) and which screens need it. A screen turns ✓ as soon as every file it needs is compiled. At the end you get a tree of every screen, the components it uses, any problems, and, for big files, what takes the space.

If nothing in the app changed since the last build, the bundle is reused (`--clear` rebuilds).
## When the app has problems

The build keeps going and tells you at the end:

- **A file with a code error** (syntax error, broken JSX) is replaced by a card showing the error. Every other screen works.
- **A missing import** (deleted file, typo, package not installed) is left blank.
- **A native-only package** gets a browser stand-in.
- **A screen that crashes while it renders** shows a card in the preview with the error, plus *Go back*, *Start again* and *Pick another screen*. The rest of the app keeps working.
## Data sources

onepeek reads the app and reports what it talks to, and how each one behaves in the file. Nothing is contacted.

| What the app uses | In the file |
|---|---|
| Supabase, AWS Amplify / SDK, GraphQL, REST (fetch, axios), Appwrite, PocketBase, Clerk, Auth0… | HTTP: recorded once with `record`, replayed offline |
| Firebase | onepeek's Firestore / Auth adapters |
| Socket.io, Pusher, Ably, realtime channels, WebSocket | live connections are not opened offline; screens show recorded data |
| AsyncStorage, MMKV, SecureStore, SQLite | browser storage, restored from the recording |
| MySQL, Postgres, MongoDB / Mongoose, Redis, Prisma | server-side: the app reaches them through an API, and that API is what gets recorded |

The file is fully offline unless you pass `--online`. Sign-in tokens in a recording (JWTs, refresh tokens, API keys, cookies) are replaced with harmless demo values when the file is packed. The app still sees the same signed-in user, but no real credential leaves your machine.
## How it works

1. **Map:** Babel parses your routes (expo-router file routes, or React Navigation `<X.Screen>`). It also parses every screen plus the components it imports, looking for `router.push`, `<Link href>`, `navigation.navigate` and `Redirect`. The label of each button is taken from its text.
2. **Bundle:** Expo SDK 50+ apps are bundled with Expo's own Metro, through an override config (`EXPO_OVERRIDE_METRO_CONFIG`). Bare React Native apps and older Expo SDKs are bundled by driving the app's own Metro directly, with `react-native` mapped to `react-native-web`. Nothing in your project is changed. If your app lacks `react-dom` / `react-native-web`, they are fetched once into `node_modules/.cache/onepeek`. Native-only modules get browser stand-ins.
3. **Pack:** everything is gzipped and base64'd into one HTML file. The viewer unpacks it with `DecompressionStream` and runs the app in a phone frame. The app gets a virtual address bar, so routing works from `file://` too.

A preview exists to show your motion design, so the app always plays its full animations, even when the viewer's system has "reduce motion" on.

## Common questions

### How do I share my React Native app without building an APK or using TestFlight?

Run `npx onepeek` in the app folder and send the HTML file it makes. It opens in any browser; nobody installs anything.

### Does it work with Expo Go apps, bare React Native, expo-router and React Navigation?

Yes. Any Expo SDK or bare React Native app bundled by Metro, with expo-router or React Navigation, in JavaScript or TypeScript.

### Does it change my project?

No. onepeek bundles through an override config and keeps its own cache in `node_modules/.cache/onepeek`. The only file it writes in your project is `.onepeek/recording.json` when you record, and that's git-ignored automatically.

### Is my data safe?

The file contains what the app showed while you recorded, so record with a demo account. Sign-in tokens (JWTs, refresh tokens, API keys, cookies) are replaced with harmless values before packing, and nothing in the file reaches the network unless you pass `--online`.

### Can I put it on my website?

Yes. Put the file anywhere and embed it with `<iframe src="app.html#embed">`; `#embed` hides the floating buttons. The [onepeek website](https://rudrasamadhiya.github.io/onepeek/) does exactly this.

### Is it an emulator?

No. It's your app's JavaScript built for the browser, so it's fast and light, but native-only features (Bluetooth, widgets, in-app purchases) become no-ops.

## Requirements and limits

- Any **Expo** app (any SDK) or **bare React Native** app (Metro), written in JavaScript or TypeScript. Routing: expo-router or React Navigation.
- **Flutter:** any app that builds for the web, with Flutter and Chrome or Edge on the computer.
- Node 18+. The file opens in Chrome 80+, Safari 16.4+, Firefox 113+.
- Modules with no browser version (Bluetooth, widgets, in-app purchases…) become no-ops. Their screens still render.
- Remote images that weren't loaded while recording need a network connection.

## Contributing

Bug reports, app compatibility reports and pull requests are welcome, for any of the three parts: React Native (`/`), Flutter (`flutter/`) and Android (`kotlin/`). Start with [CONTRIBUTING.md](CONTRIBUTING.md), which has the setup for each; questions and ideas go to [Discussions](https://github.com/Rudrasamadhiya/onepeek/discussions). Please follow the [Code of Conduct](CODE_OF_CONDUCT.md), and report security problems privately as described in [SECURITY.md](SECURITY.md).

If onepeek saved you an APK build, a ⭐ helps other people find it.

## License

[MIT](LICENSE)
