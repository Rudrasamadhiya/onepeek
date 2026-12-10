"use client";
import { motion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";
import CopyCmd from "./CopyCmd";
import { Title } from "./Sections";

function Letter({ c, i, p }: { c: string; i: number; p: MotionValue<number> }) {
  const y = useTransform(p, [i * 0.05, 0.5 + i * 0.05], ["100%", "0%"]);
  return <motion.span style={{ y }}>{c}</motion.span>;
}

export default function FinalCta() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end end"] });
  return (
    <section className="final">
      <div className="final-glow" aria-hidden="true" />
      <div className="wrap final-inner">
        <Title className="center">Send the app, *not a screenshot.*</Title>
        <p className="final-sub">Install it once, then run <code>onepeek</code> in your app folder.</p>
        <div className="final-actions">
          <CopyCmd cmd="npm i -g onepeek" />
          <CopyCmd cmd="dart pub global activate onepeek" />
          <a className="btn btn-ghost" href={`${process.env.NEXT_PUBLIC_BASE ?? ""}/docs/`}>Read the docs</a>
        </div>
      </div>
      <div className="bigword" ref={ref} aria-hidden="true">
        {[..."onepeek"].map((c, i) => <Letter key={i} c={c} i={i} p={scrollYProgress} />)}
      </div>
    </section>
  );
}
