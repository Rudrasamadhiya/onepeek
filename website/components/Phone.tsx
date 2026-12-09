"use client";
import { motion, useMotionValue, useScroll, useSpring, useTransform } from "motion/react";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { asset } from "@/lib/site";

export type PhoneHandle = { open: (screen: string) => boolean };
export const DEMO = `/demo/instant-kirana.html?v=${process.env.NEXT_PUBLIC_DEMO_V}`;
const APP_W = 390;
export const DEMO_MAP = `/demo/instant-kirana-map.html?v=${process.env.NEXT_PUBLIC_DEMO_MAP_V}`;

// The real onepeek file in a phone frame that leans toward the cursor.
// open(screen) drives the file's own screen list, the same one its viewers use.
export default function Phone({ ref, delay = 0, onScreen }: { ref?: Ref<PhoneHandle>; delay?: number; onScreen?: (name: string) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [load, setLoad] = useState(false);
  const [pressed, setPressed] = useState(false);
  // The phone turns a little as it scrolls through the screen (on every device),
  // and leans toward the cursor where there is one.
  const { scrollYProgress } = useScroll({ target: wrap, offset: ["start end", "end start"] });
  const sx = useTransform(scrollYProgress, [0, 0.5, 1], [16, 0, -12]);
  const sy = useTransform(scrollYProgress, [0, 0.5, 1], [-14, 0, 10]);
  const px = useMotionValue(0), py = useMotionValue(0);
  const cfg = { stiffness: 120, damping: 16 };
  const ry = useSpring(useTransform(() => sy.get() + px.get() * 10), cfg);
  const rx = useSpring(useTransform(() => sx.get() - py.get() * 8), cfg);
  const scale = useSpring(pressed ? 0.97 : 1, { stiffness: 400, damping: 25 });
  useEffect(() => { const t = setTimeout(() => setLoad(true), delay); return () => clearTimeout(t); }, [delay]);

  // The app always lays out on a real phone's width (390 px) and the picture is scaled
  // to the frame, so a smaller frame shrinks the app instead of squeezing it.
  const screen = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ k: 1, h: 844 });
  useEffect(() => {
    const el = screen.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (width) setFit({ k: width / APP_W, h: Math.round((height / width) * APP_W) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useImperativeHandle(ref, () => ({
    open(screen) {
      try {
        const doc = frame.current?.contentDocument;
        const b = doc?.querySelector<HTMLElement>(`#op-list [data-go="${CSS.escape(screen)}"]`);
        if (!b) return false;
        b.click();
        return true;
      } catch { return false; }
    },
  }));

  // Report which screen is showing, read from the file's own label.
  useEffect(() => {
    if (!onScreen || !load) return;
    const id = setInterval(() => {
      try {
        const w = frame.current?.contentWindow as (Window & { __onepeekShell?: unknown }) | null;
        const inner = w?.document.querySelector("iframe")?.contentWindow as (Window & { __onepeekNav?: { getCurrentRoute?: () => { name?: string } } }) | null;
        const name = inner?.__onepeekNav?.getCurrentRoute?.()?.name;
        if (name) onScreen(name);
      } catch {}
    }, 700);
    return () => clearInterval(id);
  }, [onScreen, load]);

  return (
    <motion.div
      ref={wrap}
      className="phone-tilt"
      style={{ rotateX: rx, rotateY: ry, scale, transformPerspective: 1100 }}
      onPointerDown={(e) => { if (e.pointerType === "touch") setPressed(true); }}
      onPointerUp={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      onPointerMove={(e) => {
        if (e.pointerType === "touch") return;
        const r = e.currentTarget.getBoundingClientRect();
        px.set(((e.clientX - r.left) / r.width) * 2 - 1);
        py.set(((e.clientY - r.top) / r.height) * 2 - 1);
      }}
      onPointerLeave={() => { px.set(0); py.set(0); }}
    >
      <div className="phone">
        <div className="phone-notch" aria-hidden="true" />
        <div className="phone-screen" ref={screen}>
          {load ? (
            <iframe
              ref={frame}
              src={asset(DEMO) + "#embed"}
              title="Instant Kirana, as one onepeek file. Tap around."
              style={{ width: APP_W, height: fit.h, transform: `scale(${fit.k})` }}
            />
          ) : (
            <div className="phone-wait" aria-hidden="true"><i /></div>
          )}
        </div>
        <span className="phone-shine" aria-hidden="true" />
      </div>
    </motion.div>
  );
}
