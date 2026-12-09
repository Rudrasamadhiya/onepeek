"use client";
import { motion, useInView } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Title } from "./Sections";

// What a build prints, line by line. Same shape as the real CLI output.
const LINES: [string, string][] = [
  ["cmd", "npx onepeek"],
  ["q", "? What should onepeek make? (↑↓ then Enter)"],
  ["pick", "  ❯ Preview + 3D map, one file"],
  ["dim", "    Preview only"],
  ["dim", "    Both, as two files"],
  ["ok", "✓ Corner Shop · Expo SDK 54 · React Navigation"],
  ["dim", "  Mapped 214 files · 9 screens · 31 components · 64 connections"],
  ["ok", "✓ Data: REST (axios) · Supabase · AsyncStorage"],
  ["dim", "  The file works offline: nothing in it reaches the network."],
  ["q", "? The app signs in (Login) and has no recorded data yet. Record first?"],
  ["pick", "  ❯ Yes, record real data"],
  ["dim", "    No, build now"],
  ["bar", "  Building 100% · components 31/31 · screens 9/9"],
  ["ok", "✓ Packed 77 files"],
  ["gap", ""],
  ["head", "  Screens                    code   uses"],
  ["tree", "  ┌ ✓ Home              207.4 kB   10 components"],
  ["tree", "  ├ ✓ Search            118.2 kB   5 components"],
  ["tree", "  ├ ✓ Product           114.7 kB   5 components"],
  ["tree", "  ├ ✓ Cart              110.7 kB   5 components"],
  ["warn", "  ├ ⚠ Orders            110.9 kB   4 components"],
  ["tree", "  └ ✓ Login              73.4 kB   3 components (sign-in)"],
  ["gap", ""],
  ["warn", "  ⚠ src/components/Banner.tsx:4:45  Unexpected token: shown as an error card"],
  ["dim", "  ○ phone-only, replaced with stand-ins: react-native-webview"],
  ["gap", ""],
  ["done", "  ✓ corner-shop.html  5.4 MB  9 screens · 31 components · 47s"],
];

export default function Terminal() {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, margin: "-120px" });
  const [n, setN] = useState(0);
  // Phones get the short version, all at once: no typing, no long tree to scroll sideways.
  const [small, setSmall] = useState(false);
  useEffect(() => setSmall(matchMedia("(max-width: 640px)").matches), []);
  const lines = small ? LINES.filter(([k]) => k === "cmd" || k === "ok" || k === "done") : LINES;
  useEffect(() => {
    if (!seen || small) return;
    let i = 0;
    const id = setInterval(() => { i++; setN(i); if (i >= LINES.length) clearInterval(id); }, 150);
    return () => clearInterval(id);
  }, [seen, small]);

  return (
    <section className="how" id="how">
      <div className="wrap how-grid">
        <div>
          <p className="eyebrow">How it works</p>
          <Title>One command. *One file.*</Title>
          <ol className="steps">
            <li><b>Run it in your app folder and pick your file.</b> One file with the app and its 3D map, the app alone, or both. Then onepeek maps every screen, component and connection, then builds the app for the browser with your own code, nothing redrawn.</li>
            <li><b>Watch it build.</b> Live progress by component and screen, then a tree of every screen with its size. Anything broken is listed, not fatal.</li>
            <li><b>Add real data, once.</b> If the app signs in, onepeek offers to record first: sign in with a demo account and visit a few screens. Those responses go into the file and replay offline. It only asks until a recording exists.</li>
            <li><b>Send the file.</b> Chat, email, a drive link. It opens in any browser, on a phone or a laptop. Nobody installs anything.</li>
          </ol>
        </div>
        <motion.div className="term" ref={ref} initial={{ opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.9 }}>
          <div className="term-bar" aria-hidden="true"><i /><i /><i /><span>~/corner-shop</span></div>
          <pre className="term-body" aria-label="Example build output">
            {(small ? lines : LINES.slice(0, n)).map(([k, t], i) => (
              <div key={i} className={`t-${k}`}>{k === "cmd" ? <><span className="t-p">$ </span>{t}</> : t || " "}</div>
            ))}
            {!small && n < LINES.length && <span className="t-caret" aria-hidden="true" />}
          </pre>
        </motion.div>
      </div>
    </section>
  );
}
