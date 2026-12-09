"use client";
import { useEffect } from "react";

// A soft warm light that follows the cursor across the whole page.
export default function Spotlight() {
  useEffect(() => {
    const el = document.documentElement;
    const move = (e: PointerEvent) => { el.style.setProperty("--mx", `${e.clientX}px`); el.style.setProperty("--my", `${e.clientY}px`); };
    addEventListener("pointermove", move, { passive: true });
    return () => removeEventListener("pointermove", move);
  }, []);
  return <div className="spot" aria-hidden="true" />;
}
