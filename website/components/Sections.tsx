"use client";
import { motion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef, type ReactNode } from "react";
import Tilt from "./Tilt";

const ease = [0.2, 0.7, 0.2, 1] as const;

export function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.9, delay, ease }}>
      {children}
    </motion.div>
  );
}

// Headline whose words rise out of a mask; *starred* words get the accent.
export function Title({ children, className = "" }: { children: string; className?: string }) {
  const parts = children.split(/(\*[^*]+\*)/).filter(Boolean);
  let k = 0;
  return (
    <motion.h2 className={`disp ${className}`} initial="h" whileInView="v" viewport={{ once: true, amount: 0.2 }}>
      {parts.flatMap((p) => {
        const hl = p.startsWith("*");
        return p.replace(/\*/g, "").split(" ").filter(Boolean).map((w) => (
          <span className="mask" key={k}>
            <motion.span className={hl ? "hl" : ""} variants={{ h: { y: "105%" }, v: { y: "0%" } }} transition={{ duration: 0.9, delay: (k++) * 0.06, ease }}>
              {w}
            </motion.span>
          </span>
        ));
      })}
    </motion.h2>
  );
}

export function Marquee() {
  const items = ["Expo SDK 50 → 58", "Bare React Native", "Flutter", "expo-router", "React Navigation", "TypeScript", "JSX", "Reanimated", "Skia", "Supabase", "Firebase", "GraphQL", "REST", "AsyncStorage"];
  const row = (hidden: boolean) => items.map((t) => <span key={t + hidden} aria-hidden={hidden || undefined}>{t}<i>●</i></span>);
  return (
    <div className="ticker" aria-label="Works with">
      <div className="ticker-track">{row(false)}{row(true)}</div>
    </div>
  );
}

function Word({ w, range, p, hl }: { w: string; range: [number, number]; p: MotionValue<number>; hl: boolean }) {
  const o = useTransform(p, range, [0.14, 1]);
  return <motion.span style={{ opacity: o }} className={hl ? "hl" : ""}>{w} </motion.span>;
}

export function Manifesto() {
  const ref = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.45"] });
  const text =
    "Showing someone your app is still weirdly hard. Screenshots lie, screen recordings can't be tapped, a TestFlight invite takes a day and an APK scares people. *onepeek gives them the app itself,* in a file. The real code, the real motion, real data, no login, no network. *They just open it.*";
  const words: { w: string; hl: boolean }[] = [];
  text.split(/(\*[^*]+\*)/).filter(Boolean).forEach((p) => p.replace(/\*/g, "").split(" ").filter(Boolean).forEach((w) => words.push({ w, hl: p.startsWith("*") })));
  return (
    <section className="manifesto">
      <div className="wrap">
        <p className="eyebrow">Why it exists</p>
        <p className="manifesto-text" ref={ref}>
          {words.map((x, i) => <Word key={i} w={x.w} hl={x.hl} p={scrollYProgress} range={[i / words.length, (i + 1) / words.length]} />)}
        </p>
      </div>
    </section>
  );
}

const FEATURES: { k: string; t: string; d: string; vis: string }[] = [
  { k: "01", t: "The real UI", d: "Your own code runs through react-native-web: layouts, fonts, icons, images, Reanimated, Skia and the launch animation. Nothing is screenshotted or redrawn.", vis: "ui" },
  { k: "02", t: "Sign-in, skipped", d: "Any email, password or OTP gets you in. Screens hidden behind a login are opened up in the built copy, so every screen is reachable. Your source is never touched.", vis: "login" },
  { k: "03", t: "Real data, offline", d: "Record one session with a demo account. Every screen then shows that data with no network. Tokens are scrubbed and given a fake signature before anything is saved.", vis: "data" },
  { k: "04", t: "One self-contained file", d: "Scripts, route chunks, images, fonts and the Skia engine are compressed inside. Open it from a chat, a drive, file:// or a web server.", vis: "file" },
  { k: "05", t: "Fast rebuilds", d: "Nothing changed? The last build is reused. Changed one file? Only that is recompiled. The terminal shows each component and screen as it builds.", vis: "speed" },
  { k: "06", t: "Runs on your machine", d: "No account, no upload, no AI. onepeek reads your project and Metro does the build, the same way your app is built every day.", vis: "local" },
];

function Visual({ v }: { v: string }) {
  if (v === "ui")
    return (
      <div className="vis vis-ui" aria-hidden="true">
        <div className="mini">
          <i className="m-head" /><i className="m-card" /><i className="m-card b" /><div className="m-row"><i /><i /><i /></div>
        </div>
      </div>
    );
  if (v === "login")
    return (
      <div className="vis vis-login" aria-hidden="true">
        <div className="field">demo@any.mail</div><div className="field dots">••••••</div><div className="go">Continue →</div>
        <span className="stamp">bypassed</span>
      </div>
    );
  if (v === "data")
    return (
      <div className="vis vis-data" aria-hidden="true">
        {["GET /products   200", "GET /cart       200", "POST /orders    201", "GET /me         200"].map((l, i) => (
          <motion.code key={l} initial={{ opacity: 0, x: -14 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.15 }}>{l}<b>replayed</b></motion.code>
        ))}
      </div>
    );
  if (v === "file")
    return (
      <div className="vis vis-file" aria-hidden="true">
        <div className="doc"><span>.html</span></div>
        <div className="parts"><i>js</i><i>fonts</i><i>img</i><i>data</i></div>
      </div>
    );
  if (v === "speed")
    return (
      <div className="vis vis-speed" aria-hidden="true">
        {[["first build", 100], ["one file changed", 22], ["nothing changed", 5]].map(([n, w], i) => (
          <div key={n} className="sbar"><span>{n}</span><div><motion.i initial={{ width: 0 }} whileInView={{ width: `${w}%` }} viewport={{ once: true }} transition={{ duration: 1.1, delay: i * 0.15, ease }} /></div></div>
        ))}
      </div>
    );
  return (
    <div className="vis vis-local" aria-hidden="true">
      <div className="laptop"><i /></div>
      <span className="nope">no cloud</span>
    </div>
  );
}

export function Features() {
  return (
    <section className="features" id="features">
      <div className="wrap">
        <p className="eyebrow">What you get</p>
        <Title>Not a mockup. *The app.*</Title>
        <div className="fgrid">
          {FEATURES.map((f, i) => (
            <Reveal key={f.k} delay={(i % 3) * 0.08}>
              <Tilt className="fcard">
                <Visual v={f.vis} />
                <div className="fcard-text">
                  <span className="fcard-k">{f.k}</span>
                  <h3>{f.t}</h3>
                  <p>{f.d}</p>
                </div>
              </Tilt>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

const PROBLEMS = [
  ["A file with a code error", "The build goes on. That part shows a card with the file, line and message; the rest of the app works."],
  ["An import that doesn't exist", "Listed after the build, with the file that asked for it. It becomes an empty module instead of a failed build."],
  ["A screen that crashes", "A card says which screen and why, with Go back, Start again and Pick another screen. The file stays usable."],
  ["A phone-only module", "Camera, Bluetooth, payments, native maps: replaced with a quiet stand-in, and named in the summary."],
  ["Very old or very new Expo", "SDK 50 and newer through expo export, older ones and bare apps through Metro directly. JS, TS, JSX and TSX."],
];

export function Resilience() {
  return (
    <section className="resil">
      <div className="wrap resil-grid">
        <div>
          <p className="eyebrow">When things go wrong</p>
          <Title>It *doesn&apos;t stop.*</Title>
          <p className="lead">Real projects have half-finished screens and modules that only exist on a phone. onepeek builds what it can, shows what it couldn&apos;t, and tells you exactly where.</p>
        </div>
        <ul className="plist">
          {PROBLEMS.map(([h, d], i) => (
            <Reveal key={h} delay={i * 0.06}>
              <li><span className="p-k">{String(i + 1).padStart(2, "0")}</span><div><h3>{h}</h3><p>{d}</p></div></li>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

const DATA = [
  ["REST · GraphQL · axios · fetch", "Recorded, then replayed offline. Unrecorded calls fail as if offline."],
  ["Supabase · Appwrite · PocketBase · Parse", "Their HTTP calls are recorded and replayed like any other request."],
  ["Firebase", "Firestore reads come from the recording; writes work in memory. Auth signs in as the recorded user."],
  ["AsyncStorage · localStorage", "Phone storage becomes browser storage, restored from the recording: onboarding flags, settings."],
  ["Socket.io · Pusher · Ably · MQTT", "Live connections aren't opened offline; screens show the recorded data."],
  ["Postgres · MySQL · Mongo · Redis · Prisma", "Server-side. The app reaches them through your API, and that API is what gets recorded."],
];

export function DataSources() {
  return (
    <section className="data" id="data">
      <div className="wrap">
        <p className="eyebrow">Your backend</p>
        <Title>Whatever it talks to, *it works offline.*</Title>
        <p className="lead">onepeek reads your code to find out what the app talks to and tells you, before the build, how each one will behave in the file.</p>
        <div className="dtable" role="table" aria-label="Data sources">
          {DATA.map(([a, b], i) => (
            <Reveal key={a} delay={i * 0.05}>
              <div className="drow" role="row"><span role="cell">{a}</span><span role="cell">{b}</span></div>
            </Reveal>
          ))}
        </div>
        <p className="warnline">Everything you see while recording ends up in the file you share. Use a demo account.</p>
      </div>
    </section>
  );
}

const COMPAT = [
  ["React Native · Expo", "Expo SDK 50 → 58 via expo export; bare React Native and older Expo via Metro"],
  ["Flutter", "Any app that builds for the web; the real app runs in the file"],
  ["Routing", "expo-router, React Navigation stack / tabs / drawer"],
  ["Languages", "JavaScript, TypeScript, JSX, TSX, path aliases"],
  ["Motion", "Reanimated, Skia and the Animated API"],
  ["Viewers", "Any modern browser, phone or desktop, offline"],
];

export function Compat() {
  return (
    <section className="compat">
      <div className="wrap">
        <p className="eyebrow">Compatibility</p>
        <Title>Built for *any app.*</Title>
        <div className="cgrid">
          {COMPAT.map(([h, d], i) => (
            <Reveal key={h} delay={(i % 3) * 0.06}><div className="ccard"><h3>{h}</h3><p>{d}</p></div></Reveal>
          ))}
        </div>
        <p className="lead faint">React Native needs Node 18+ and the app&apos;s dependencies installed; Flutter needs Flutter and Chrome or Edge. onepeek is an early preview (0.x): if it trips on your app, <a href="https://github.com/Rudrasamadhiya/onepeek/issues">open an issue</a> with the terminal output.</p>
      </div>
    </section>
  );
}

const FAQ = [
  ["Does the person I send it to need anything?", "A browser. No app, no account, no internet. The file opens from a chat attachment, a download or a drive link."],
  ["Does it change my project?", "No. Everything happens in a copy that Metro builds. Your source files and config stay as they are; the build cache lives in node_modules/.cache."],
  ["Is it an AI tool?", "No. It is a normal command-line tool. It reads your project, runs Metro and packs the result. Nothing leaves your machine."],
  ["What about secrets and personal data?", "Use a demo account when recording. Tokens are replaced with harmless look-alikes before they are saved, and the file makes no network calls."],
  ["How big is the file?", "Usually 2 to 15 MB. When it is bigger, the summary shows what takes the space."],
  ["Why is it 0.x?", "It works on the apps it has been tested on, and it is being tried on more. Version 1.0 comes after that."],
];

export function Faq() {
  return (
    <section className="faq" id="faq">
      <div className="wrap faq-grid">
        <div>
          <p className="eyebrow">Questions</p>
          <Title>Good *questions.*</Title>
        </div>
        <div className="faq-list">
          {FAQ.map(([q, a]) => (
            <details key={q}>
              <summary>{q}<i aria-hidden="true" /></summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

const OUTS = [
  { t: "Preview + 3D map", d: "One file: the app in a phone, beside the map of every screen and the buttons on the current one. Best for reviews and handovers.", flag: "--output map", files: [["app.html", true, true]] },
  { t: "Preview only", d: "One file: just the app, full screen on phones and in a phone frame on laptops. Best for showing people.", flag: "--output app", files: [["app.html", true, false]] },
  { t: "Both", d: "Two files: the clean preview to send around, and the one with the map for your team.", flag: "--output both", files: [["app.html", true, false], ["app-map.html", false, true]] },
] as const;

export function Outputs() {
  return (
    <section className="outputs" id="outputs">
      <div className="wrap">
        <p className="eyebrow">Pick your file</p>
        <Title>The map is *optional.*</Title>
        <p className="lead">Not everyone you send it to needs the map. onepeek asks when you build, the way create-vite asks for a framework, or you pass the choice as a flag.</p>
        <div className="outs">
          {OUTS.map((o, i) => (
            <Reveal key={o.t} delay={i * 0.08}>
              <Tilt className="out">
                <div className="files" aria-hidden="true">
                  {o.files.map(([n, hot, map]) => <span key={n} className={`f ${hot ? "hot" : ""}`}><i />{map && <i />}{n}</span>)}
                </div>
                <h3>{o.t}</h3>
                <p>{o.d}</p>
                <code>npx onepeek {o.flag}</code>
              </Tilt>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
