"use client";
import { motion, useMotionTemplate, useMotionValue, useScroll, useSpring, useTransform } from "motion/react";
import { useRef, type ReactNode } from "react";

// A card that leans toward the cursor, with a warm glare that follows it.
export default function Tilt({ children, className = "", max = 7 }: { children: ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLElement>(null);
  const px = useMotionValue(0.5), py = useMotionValue(0.5);
  const cfg = { stiffness: 170, damping: 15, mass: 0.6 };
  // Cards tip back as they enter the screen and settle flat in the middle: works without a mouse.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "center center"] });
  const lean = useTransform(scrollYProgress, [0, 1], [12, 0]);
  const rx = useSpring(useTransform(() => lean.get() + (py.get() - 0.5) * -2 * max), cfg);
  const press = useSpring(1, { stiffness: 420, damping: 24 });
  const ry = useSpring(useTransform(px, [0, 1], [-max, max]), cfg);
  const gx = useTransform(px, (v) => `${v * 100}%`), gy = useTransform(py, (v) => `${v * 100}%`);
  const glare = useMotionTemplate`radial-gradient(380px circle at ${gx} ${gy}, rgba(255,107,61,0.13), transparent 60%)`;
  return (
    <motion.article
      className={`tilt ${className}`}
      ref={ref}
      style={{ rotateX: rx, rotateY: ry, scale: press, transformPerspective: 900 }}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        px.set((e.clientX - r.left) / r.width);
        py.set((e.clientY - r.top) / r.height);
      }}
      onPointerDown={(e) => {
        // A tap presses the card in and lights it where the finger is.
        const r = e.currentTarget.getBoundingClientRect();
        px.set((e.clientX - r.left) / r.width);
        py.set((e.clientY - r.top) / r.height);
        press.set(0.97);
      }}
      onPointerUp={() => press.set(1)}
      onPointerCancel={() => { press.set(1); px.set(0.5); py.set(0.5); }}
      onPointerLeave={() => { press.set(1); px.set(0.5); py.set(0.5); }}
    >
      {children}
      <motion.span className="tilt-glare" style={{ background: glare }} aria-hidden="true" />
    </motion.article>
  );
}
