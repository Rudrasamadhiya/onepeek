# onepeek

**Your whole app in one HTML file.** Anyone can tap through the real screens, with the real animations, in any browser. They don't need to install anything, and nobody has to build an APK.

```bash
npx onepeek
```

You get a single `your-app.html`:

- **The real UI.** It runs your actual app code through `react-native-web`, so layouts, fonts, icons, images, Reanimated, Skia and launch animations behave the same as in the app. Nothing is redrawn.
- **A 3D map of the app.** Every screen is a sphere and every button that leads somewhere is an arrow. You can drag to orbit it, and clicking a screen opens it on the phone.
- **"Buttons on this screen".** For the screen you're on, it lists every button and the screen it opens, plus the screens that lead here.
- **Sign-in is bypassed.** Any email, password or OTP (e.g. `12345`) gets you in.
- **Real data, offline.** Record one session with a demo account and every screen shows that data, with no network needed.
- **Fully offline and self-contained.** Scripts, images, fonts and the Skia engine are compressed into the file.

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

## Requirements and limits

- Any **Expo** app (any SDK) or **bare React Native** app (Metro), written in JavaScript or TypeScript. Routing: expo-router or React Navigation.
- Node 18+. The file opens in Chrome 80+, Safari 16.4+, Firefox 113+.
- Modules with no browser version (Bluetooth, widgets, in-app purchases…) become no-ops. Their screens still render.
- Remote images that weren't loaded while recording need a network connection.

## License

MIT
