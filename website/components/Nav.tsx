"use client";
import Link from "next/link";
import { motion, useMotionValueEvent, useScroll } from "motion/react";
import { useEffect, useState } from "react";
import { GITHUB, NPM, asset } from "@/lib/site";

const LINKS = [
  ["Demo", "/#demo"],
  ["How it works", "/#how"],
  ["Map", "/#map"],
  ["Features", "/#features"],
  ["Data", "/#data"],
  ["FAQ", "/#faq"],
];

export default function Nav() {
  const { scrollY } = useScroll();
  const [hidden, setHidden] = useState(false);
  const [solid, setSolid] = useState(false);
  const [stars, setStars] = useState<number | null>(null);
  useMotionValueEvent(scrollY, "change", (y) => {
    const prev = scrollY.getPrevious() ?? 0;
    setHidden(y > prev && y > 500);
    setSolid(y > 20);
  });
  useEffect(() => {
    fetch("https://api.github.com/repos/Rudrasamadhiya/onepeek")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && typeof j.stargazers_count === "number" && setStars(j.stargazers_count))
      .catch(() => {});
  }, []);

  return (
    <motion.nav className={`nav ${solid ? "solid" : ""}`} animate={{ y: hidden ? -90 : 0 }} transition={{ duration: 0.35, ease: [0.2, 0.7, 0.2, 1] }} aria-label="Main">
      <div className="nav-in">
        <Link className="brand" href="/"><img src={asset("/icon.svg")} alt="" width={26} height={26} />onepeek</Link>
        <div className="nav-links">
          {LINKS.map(([t, h]) => <Link key={h} href={h}>{t}</Link>)}
          <Link href="/docs/">Docs</Link>
          <a href={asset("/video/")}>Video</a>
        </div>
        <div className="nav-right">
          <a className="btn btn-ghost btn-sm" href={NPM}>npm</a>
          <a className="btn btn-ghost btn-sm" href={GITHUB}>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.15-1.11-1.46-1.11-1.46-.9-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.08.63-1.33-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.93.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z" /></svg>
            {stars != null ? stars.toLocaleString() : "GitHub"}
          </a>
        </div>
      </div>
    </motion.nav>
  );
}
