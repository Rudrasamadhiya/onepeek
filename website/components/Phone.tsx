"use client";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { asset } from "@/lib/site";

export type PhoneHandle = { open: (screen: string) => boolean };
export const DEMO = "/demo/instant-kirana.html";

// The real onepeek file in a phone frame that leans toward the cursor.
// open(screen) drives the file's own screen list, the same one its viewers use.
export default function Phone({ ref, delay = 0, onScreen }: { ref?: Ref<PhoneHandle>; delay?: number; onScreen?: (name: string) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [load, setLoad] = useState(false);
  const px = useMotionValue(0), py = useMotionValue(0);
  const cfg = { stiffness: 120, damping: 16 };
  const ry = useSpring(useTransform(px, [-1, 1], [-10, 10]), cfg);
  const rx = useSpring(useTransform(py, [-1, 1], [8, -8]), cfg);

  useEffect(() => { const t = setTimeout(() => setLoad(true), delay); return () => clearTimeout(t); }, [delay]);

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
      className="phone-tilt"
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 1100 }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        px.set(((e.clientX - r.left) / r.width) * 2 - 1);
        py.set(((e.clientY - r.top) / r.height) * 2 - 1);
      }}
      onPointerLeave={() => { px.set(0); py.set(0); }}
    >
      <div className="phone">
        <div className="phone-notch" aria-hidden="true" />
        {load ? (
          <iframe ref={frame} src={asset(DEMO)} title="Instant Kirana, as one onepeek file. Tap around." />
        ) : (
          <div className="phone-wait" aria-hidden="true"><i /></div>
        )}
        <span className="phone-shine" aria-hidden="true" />
      </div>
    </motion.div>
  );
}
