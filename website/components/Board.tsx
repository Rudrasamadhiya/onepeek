"use client";
import { useInView } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { VERSION } from "@/lib/site";
import { useStats } from "@/lib/useStats";
import { Title } from "./Sections";

const CHARS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,·";
const CELLS = 9;

// A row of split-flap tiles that spin through characters before settling on the value.
function Flaps({ value, go }: { value: string; go: boolean }) {
  const target = value.toUpperCase().padStart(CELLS, " ").slice(-CELLS);
  const [shown, setShown] = useState(" ".repeat(CELLS));
  const [flip, setFlip] = useState<number[]>([]);
  useEffect(() => {
    if (!go) return;
    const left = [...target].map((_, k) => 6 + k * 2 + Math.floor(Math.random() * 5));
    const id = setInterval(() => {
      const busy = left.some((n) => n > 0);
      setShown([...target].map((c, k) => (left[k] > 0 ? CHARS[Math.floor(Math.random() * CHARS.length)] : c)).join(""));
      setFlip(left.map((n, k) => (n > 0 ? k : -1)).filter((k) => k >= 0));
      left.forEach((n, k) => { if (n > 0) left[k] = n - 1; });
      if (!busy) clearInterval(id);
    }, 55);
    return () => clearInterval(id);
  }, [target, go]);
  return (
    <div className="flaps" aria-label={value}>
      {[...shown].map((c, k) => <span key={k} aria-hidden="true" className={`flap ${/[0-9]/.test(c) ? "g" : ""} ${flip.includes(k) ? "flip" : ""}`}>{c}</span>)}
    </div>
  );
}

export default function Board() {
  const s = useStats();
  const ref = useRef<HTMLDivElement>(null);
  const go = useInView(ref, { once: true, amount: 0.3 });
  const n = (v?: number) => (v == null ? (s.loaded ? "0" : "") : v.toLocaleString("en-US"));
  const rows: [string, string][] = [
    ["npm downloads · 12 months", n(s.year)],
    ["npm downloads · 30 days", n(s.month)],
    ["npm downloads · 7 days", n(s.week)],
    ["GitHub stars", n(s.stars)],
    ["Latest version", `V${s.version ?? VERSION}`],
    ["Price", "FREE MIT"],
  ];
  return (
    <section className="numbers" id="numbers">
      <div className="wrap">
        <p className="eyebrow">Live from npm and GitHub</p>
        <Title>The *numbers.*</Title>
        <div className="board" ref={ref}>
          <div className="board-head"><span>onepeek · build board</span><span className="blink">● live</span></div>
          {rows.map(([k, v]) => (
            <div className="brow" key={k}><label>{k}</label><Flaps value={v} go={go && v !== ""} /></div>
          ))}
        </div>
      </div>
    </section>
  );
}
