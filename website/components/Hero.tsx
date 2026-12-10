"use client";
import dynamic from "next/dynamic";
import { motion, useScroll, useTransform } from "motion/react";
import { useRef, useState } from "react";
import { NPM, PUB, PUB_VERSION, VERSION, asset } from "@/lib/site";
import CopyCmd from "./CopyCmd";
import Phone, { DEMO_MAP } from "./Phone";

const HeroScene = dynamic(() => import("./HeroScene"), { ssr: false });

const ease = [0.2, 0.7, 0.2, 1] as const;

function Letters({ text, delay = 0, className = "" }: { text: string; delay?: number; className?: string }) {
  return (
    <span className={`hero-line ${className}`} aria-hidden="true">
      {[...text].map((c, i) => (
        <motion.span key={i} initial={{ y: "110%" }} animate={{ y: "0%" }} transition={{ duration: 1, delay: delay + i * 0.06, ease }}>
          {c}
        </motion.span>
      ))}
    </span>
  );
}

/** The steps for each platform, in the order you run them: install once, build, then real data. */
const PLATFORMS = [
  {
    id: "rn", label: "React Native · Expo", steps: [
      { label: "Install", cmd: "npm i -g onepeek" },
      { label: "Build", cmd: "onepeek", note: "in your app folder" },
      { label: "Record", cmd: "onepeek record", note: "real data, once" },
    ],
  },
  {
    id: "flutter", label: "Flutter", steps: [
      { label: "Install", cmd: "dart pub global activate onepeek" },
      { label: "Build", cmd: "onepeek", note: "in your app folder" },
      { label: "Sign in", cmd: "onepeek --input email=demo@test.dev --input password=demo1234", note: "if the app signs in" },
    ],
  },
] as const;

export default function Hero() {
  const [tab, setTab] = useState<string>("rn");
  const platform = PLATFORMS.find((p) => p.id === tab)!;
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const phoneY = useTransform(scrollYProgress, [0, 1], ["0%", "12%"]);
  const sceneY = useTransform(scrollYProgress, [0, 1], ["0%", "25%"]);

  return (
    <header className="hero" ref={ref} id="demo">
      <div className="hero-bg" aria-hidden="true" />
      <motion.div className="hero-canvas" style={{ y: sceneY }} aria-hidden="true"><HeroScene /></motion.div>
      <div className="wrap hero-grid">
        <div className="hero-text">
          <motion.div className="pills" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.7, ease }}>
            <a className="pill" href={NPM}><span className="pill-dot" /> npm v{VERSION} <span aria-hidden="true">→</span></a>
            <a className="pill" href={PUB}><span className="pill-dot" /> pub.dev v{PUB_VERSION} · new <span aria-hidden="true">→</span></a>
          </motion.div>
          <h1 className="hero-title">
            <span className="sr-only">onepeek: your whole React Native or Flutter app in one HTML file</span>
            <Letters text="One file." delay={0.15} />
            <Letters text="Whole app." delay={0.45} className="accent" />
          </h1>
          <motion.p className="hero-sub" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 0.8, ease }}>
            onepeek turns any <em>React Native</em>, <em>Expo</em> or <em>Flutter</em> app into a single HTML file. The real screens, the real animations, sign-in skipped, real data replayed offline. Send it in a chat; they open it in a browser and tap around.
          </motion.p>
          <motion.div className="install" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.05, duration: 0.8, ease }}>
            <div className="install-tabs" role="tablist" aria-label="Platform">
              {PLATFORMS.map((t) => (
                <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
                  {t.label}
                  {tab === t.id && <motion.i layoutId="tab-ind" className="tab-ind" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
                </button>
              ))}
              <span className="install-soon">Android · soon</span>
            </div>
            <ol className="install-steps" role="tabpanel">
              {platform.steps.map((s, i) => (
                <li key={platform.id + s.label}>
                  <span className="install-step"><b>{i + 1}</b> {s.label}{"note" in s && <em> · {s.note}</em>}</span>
                  <CopyCmd cmd={s.cmd} />
                </li>
              ))}
            </ol>
          </motion.div>
          <motion.ul className="hero-facts" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3 }}>
            <li><b>0</b> installs for the viewer</li>
            <li><b>0</b> network calls in the file</li>
            <li><b>0</b> AI, runs on your machine</li>
          </motion.ul>
        </div>

        <motion.div className="hero-phone-wrap" style={{ y: phoneY }} initial={{ opacity: 0, y: 60, rotate: 4 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: 0.5, duration: 1.2, ease }}>
          <Phone delay={900} />
          <p className="phone-cap">
            <span className="live-dot" /> Live: Instant Kirana, a real Expo app. Tap anything. <a href={asset(DEMO_MAP)} target="_blank" rel="noreferrer">Open with its map ↗</a>
          </p>
        </motion.div>
      </div>
    </header>
  );
}
