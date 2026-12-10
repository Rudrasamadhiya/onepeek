import type { Metadata } from "next";
import CodeBlock from "@/components/CodeBlock";
import DocsNav from "@/components/DocsNav";
import { GITHUB, VERSION } from "@/lib/site";

export const metadata: Metadata = { title: "Docs", description: "How to use onepeek: install, commands, options, recording real data, problems, data sources and troubleshooting.", alternates: { canonical: "docs/" } };

const TOC: [string, string][] = [
  ["install", "Install"],
  ["quick-start", "Quick start"],
  ["flutter", "Flutter"],
  ["commands", "Commands"],
  ["output", "Choosing the file"],
  ["options", "Options"],
  ["record", "Real data with record"],
  ["build-view", "While it builds"],
  ["problems", "When the app has problems"],
  ["data", "Data sources"],
  ["sharing", "Sharing the file"],
  ["how", "How it works"],
  ["requirements", "Requirements"],
  ["troubleshooting", "Troubleshooting"],
];

const OPTIONS: [string, string][] = [
  ["--project <dir>", "App folder. Default: the current folder."],
  ["--out <file>", "Output file. Default: <app-name>.html."],
  ["--output <kind>", "map: preview + 3D map in one file. app: preview only. both: <app>.html (preview) and <app>-map.html (with map). Asked when not given."],
  ["--start <path>", "Screen to open first. Default: /."],
  ["--name <text>", "App name shown in the viewer."],
  ["--accent <#hex>", "Viewer accent colour."],
  ["--signed-in", "Start already signed in as the recorded or demo user."],
  ["--data <file|none>", "Recording to embed. Default: .onepeek/recording.json."],
  ["--record", "The app signs in and nothing is recorded yet: record a demo session before building, without asking."],
  ["--no-record", "Build with a demo user and don't ask about recording."],
  ["--online", "Let requests that weren't recorded reach the network."],
  ["--stub <module>", "Treat a native-only module as a no-op. Repeatable."],
  ["--all-assets", "Keep icon fonts the app doesn't seem to use."],
  ["--clear", "Clear Metro's cache and rebuild everything."],
  ["--verbose", "Show Metro's own output."],
  ["--no-minify", "Readable bundle, for debugging."],
];

const DATA: [string, string][] = [
  ["Supabase, Amplify / AWS SDK, GraphQL, REST (fetch, axios), Appwrite, PocketBase, Clerk, Auth0", "HTTP: recorded once with record, replayed offline."],
  ["Firebase", "Firestore reads come from the recording; writes work in memory for the session. Auth signs in as the recorded user."],
  ["Socket.io, Pusher, Ably, WebSocket, realtime channels", "Live connections aren't opened offline; screens show recorded data."],
  ["AsyncStorage, MMKV, SecureStore, SQLite", "Browser storage, restored from the recording."],
  ["MySQL, Postgres, MongoDB / Mongoose, Redis, Prisma", "Server-side: the app reaches them through an API, and that API is what gets recorded."],
];

const TROUBLE: [string, string][] = [
  ["The build stops with a Metro error", "Run with --verbose to see Metro's own output, then --clear to rebuild from scratch. If it still fails, open an issue with the terminal output."],
  ["A screen is blank", "Look at the summary: a ⚠ next to it means a file it needs has a code error or a missing import. The file and line are listed."],
  ["A screen shows the crash card", "That screen threw while it rendered, usually because it expected data. Record a session that visits it (npx onepeek record), or pass --signed-in."],
  ["Everything shows the sign-in screen", "Pass --signed-in, or record once. onepeek also opens up screens that only exist after sign-in, so you can pick them from the screen list."],
  ["A native module breaks the build", "Add --stub <module-name>. Its calls become no-ops and the screens that use it still render."],
  ["The file is very big", "The summary shows what takes the space. Large videos and unused icon fonts are the usual reasons."],
  ["Port 8099 is busy during record", "onepeek moves to the next free port. Pass --port to choose one."],
];

function H({ id, children }: { id: string; children: React.ReactNode }) {
  return <h2 id={id}><a href={`#${id}`} aria-hidden="true">#</a>{children}</h2>;
}

export default function Docs() {
  return (
    <div className="docs wrap">
      <DocsNav items={TOC} />
      <article className="docs-body">
        <p className="eyebrow">Documentation · v{VERSION}</p>
        <h1 className="docs-title">Use onepeek</h1>
        <p className="lead">One command turns a React Native, Expo or Flutter app into one HTML file. Install it once, then build in your app folder. This page covers everything it does and every option.</p>

        <H id="install">Install</H>
        <p>Install it once for your platform. After that, <code>onepeek</code> works in any app folder.</p>
        <CodeBlock label="React Native · Expo" code={"$ npm i -g onepeek"} />
        <p>Needs Node 18 or newer, and your app&apos;s own dependencies installed (<code>npm install</code> has been run). To try it without installing, put <code>npx</code> in front of any command: <code>npx onepeek</code>.</p>
        <CodeBlock label="Flutter" code={"$ dart pub global activate onepeek"} />
        <p>Needs Flutter and Chrome or Edge. If <code>onepeek</code> isn&apos;t found afterwards, add Dart&apos;s global bin folder to your PATH; the install prints where it is. More in the <a href="#flutter">Flutter</a> section.</p>
        <p>Android (Kotlin and Java) is coming soon as a Gradle plugin.</p>

        <H id="quick-start">Quick start</H>
        <ol className="docs-steps">
          <li><b>Install:</b> <code>npm i -g onepeek</code> (for Flutter, see <a href="#flutter">Flutter</a>).</li>
          <li><b>Open a terminal in the app folder</b> (where its <code>package.json</code> is).</li>
          <li><b>Build:</b> <code>onepeek</code>. You get <code>&lt;app-name&gt;.html</code> next to the project.</li>
          <li><b>Record real data:</b> if the app signs in, onepeek offers to record first. Say yes, sign in with a demo account, visit a few screens, click Save &amp; build. To record again later: <code>onepeek record</code>.</li>
          <li><b>Send the file.</b> It opens in any browser, offline.</li>
        </ol>

        <H id="flutter">Flutter</H>
        <ol className="docs-steps">
          <li><b>Install:</b> <code>dart pub global activate onepeek</code></li>
          <li><b>Build:</b> run <code>onepeek</code> in your Flutter project. It builds the app for the web, opens it in a hidden Chrome or Edge, taps through every screen and writes <code>build/onepeek/&lt;app&gt;.html</code>. No phone or emulator.</li>
          <li><b>Sign in:</b> there&apos;s no record step. If the app signs in, give it a demo account to type: <code>onepeek --input email=demo@test.dev --input password=demo1234</code></li>
        </ol>
        <p>The file runs your real app (every widget, scroll and animation) next to a 3D map that follows it as you tap. If the project has no web support yet, add it once with <code>flutter create --platforms web .</code></p>
        <CodeBlock code={"$ dart pub global activate onepeek        # install once\n$ onepeek                                 # build\n$ onepeek --input email=demo@test.dev     # what to type into sign-in fields\n$ onepeek --max-screens 30 --minutes 5    # a quicker first pass\n$ onepeek --web-dir build/web             # skip the build, use this one\n$ onepeek --screenshots-only              # a small file of screenshots, no running app\n$ onepeek --show                          # watch the browser while it works"} />

        <H id="commands">Commands</H>
        <p>React Native and Expo:</p>
        <CodeBlock code={"$ npm i -g onepeek            # install once\n$ onepeek                     # build <app-name>.html from the app in this folder\n$ onepeek record              # sign in once with a demo account; real data goes into the file\n$ onepeek map                 # print every screen and the buttons that link them\n$ onepeek map --json m.json   # the same map as JSON\n$ onepeek serve app.html      # open a built file on http://localhost"} />

        <H id="output">Choosing the file</H>
        <p>When you build, onepeek asks what to make. Move with the arrow keys and press Enter:</p>
        <CodeBlock label="terminal" code={"? What should onepeek make? (↑↓ then Enter)\n  ❯ Preview + 3D map, one file   app.html: tap through the app beside a map of every screen\n    Preview only                 app.html: just the app in a phone, simplest to share\n    Both, as two files           app.html (preview) + app-map.html (preview with map)"} />
        <p>Skip the question with a flag. Where there is no terminal to ask in (CI, scripts), onepeek makes the first kind.</p>
        <CodeBlock code={"$ npx onepeek --output map    # one file, preview + 3D map\n$ npx onepeek --output app    # one file, preview only\n$ npx onepeek --output both   # app.html and app-map.html"} />
        <p>A file can also be embedded on your own page in an <code>&lt;iframe&gt;</code>. Add <code>#embed</code> to its address to hide its floating buttons: <code>&lt;iframe src=&quot;app.html#embed&quot;&gt;</code>.</p>

        <H id="options">Options</H>
        <div className="docs-table">
          {OPTIONS.map(([k, v]) => <div key={k}><code>{k}</code><span>{v}</span></div>)}
        </div>
        <CodeBlock code={'$ npx onepeek --out demo.html --start /store --name "My App" --accent "#ff6b3d"'} />

        <H id="record">Real data with record</H>
        <p>You rarely need to start it yourself. When the app has a sign-in screen and nothing has been recorded yet, <code>npx onepeek</code> asks before it builds:</p>
        <CodeBlock label="terminal" code={"? The app signs in (Login) and has no recorded data yet. Record a demo session first?\n  ❯ Yes, record real data   opens on localhost: sign in with a demo account, visit screens, Save & build\n    No, build now            screens open with a demo user and empty data"} />
        <p>Once a recording exists it doesn&apos;t ask again. <code>--record</code> and <code>--no-record</code> answer it up front; scripts and CI are never asked and never record. To record again later, run it directly:</p>
        <CodeBlock code="$ npx onepeek record" />
        <ol className="docs-steps">
          <li>Open <code>http://localhost:8099</code> and sign in with a <b>demo account</b>.</li>
          <li>Visit the screens you want people to see.</li>
          <li>Click <b>Save &amp; build</b>.</li>
        </ol>
        <p>onepeek saves <code>.onepeek/recording.json</code> (and git-ignores it), then rebuilds. In the file, <code>fetch</code> and <code>XMLHttpRequest</code> responses are replayed, app storage is restored, and requests that weren&apos;t recorded fail as if offline.</p>
        <p>Sign-in tokens in the recording (JWTs, refresh tokens, API keys, cookies) are replaced with harmless demo values when the file is packed. The app still sees the same signed-in user, but no real credential leaves your machine.</p>
        <p className="docs-warn">Everything you see during record ends up in the file you share. Use a demo account, never a personal one.</p>

        <H id="build-view">While it builds</H>
        <p>Before anything is compiled, every file is mapped: what it is (screen, layout, component, hook) and which screens need it. The terminal then shows each group filling up, and a screen turns ✓ as soon as everything it needs is compiled.</p>
        <CodeBlock label="output" code={"✓ 14 screens, 45 connections (react-navigation)\n✓ 13 components · 14 screens · 23 hooks & code (.js .jsx .ts .tsx)\n✓ Data: REST (axios) · Socket.io · AsyncStorage\n  Building 58% · components 9/13 · screens 6/14\n  → src/screens/Checkout.tsx"} />
        <p>At the end you get a tree of every screen with its code size and the components it uses, any problems, and, for big files, what takes the space. If nothing changed since the last build, the previous build is reused; <code>--clear</code> forces a full rebuild.</p>

        <H id="problems">When the app has problems</H>
        <p>The build keeps going and tells you at the end.</p>
        <ul className="docs-list">
          <li><b>A file with a code error</b> (syntax error, broken JSX) becomes a card showing the file, line and error. Every other screen works.</li>
          <li><b>A missing import</b> (deleted file, typo, package not installed) is left empty and listed with the file that asked for it.</li>
          <li><b>A native-only package</b> gets a browser stand-in, named in the summary.</li>
          <li><b>A screen that crashes while it renders</b> shows a card with the error and <i>Go back</i>, <i>Start again</i> and <i>Pick another screen</i>.</li>
        </ul>

        <H id="data">Data sources</H>
        <p>onepeek reads the app and reports what it talks to, and how each one behaves in the file. Nothing is contacted.</p>
        <div className="docs-table wide">
          {DATA.map(([k, v]) => <div key={k}><span className="strong">{k}</span><span>{v}</span></div>)}
        </div>
        <p>The file is fully offline unless you build with <code>--online</code>.</p>

        <H id="sharing">Sharing the file</H>
        <p>It is one HTML file: attach it to a chat or an email, put it in a drive, or host it anywhere static. It opens from <code>file://</code> too. On phones, it opens in the browser; the viewer shows the app full screen with the screen list and the map one tap away.</p>
        <CodeBlock code="$ npx onepeek serve my-app.html   # try it over http://localhost first" />

        <H id="how">How it works</H>
        <ol className="docs-steps">
          <li><b>Map.</b> Babel parses your routes (expo-router file routes, or React Navigation <code>&lt;X.Screen&gt;</code>) and every screen&apos;s components, looking for <code>router.push</code>, <code>&lt;Link href&gt;</code>, <code>navigation.navigate</code> and <code>Redirect</code>. Each button&apos;s label comes from its text.</li>
          <li><b>Bundle.</b> Expo SDK 50+ apps are bundled with Expo&apos;s own Metro through an override config. Bare React Native apps and older Expo SDKs are bundled by driving the app&apos;s Metro directly, with <code>react-native</code> mapped to <code>react-native-web</code>. Nothing in your project is changed; if <code>react-dom</code> or <code>react-native-web</code> are missing, they are fetched once into <code>node_modules/.cache/onepeek</code>.</li>
          <li><b>Pack.</b> Scripts, route chunks, images and fonts are compressed into one HTML file. The viewer unpacks them in the browser and runs the app in a phone frame, with a virtual address bar so routing works from <code>file://</code>.</li>
        </ol>
        <p>A preview exists to show your motion design, so the app always plays its full animations, even when the viewer&apos;s system has &quot;reduce motion&quot; on.</p>

        <H id="requirements">Requirements</H>
        <ul className="docs-list">
          <li>Any Expo app or bare React Native app, in JavaScript or TypeScript. Routing with expo-router or React Navigation.</li>
          <li>Flutter: any app that builds for the web (<code>flutter build web</code>), with Chrome or Edge on the computer.</li>
          <li>Node 18+. The file opens in Chrome 80+, Safari 16.4+ and Firefox 113+.</li>
          <li>Modules with no browser version (Bluetooth, widgets, in-app purchases…) become no-ops; their screens still render.</li>
          <li>Remote images that weren&apos;t loaded while recording need a connection.</li>
        </ul>

        <H id="troubleshooting">Troubleshooting</H>
        <div className="docs-faq">
          {TROUBLE.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </div>
        <p>Still stuck? <a href={`${GITHUB}/issues/new`}>Open an issue</a> with the terminal output. onepeek is an early 0.x release, and every report helps.</p>
      </article>
    </div>
  );
}
