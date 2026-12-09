"use client";
import { useEffect, useState } from "react";

// Sidebar table of contents that follows the section you are reading.
export default function DocsNav({ items }: { items: [string, string][] }) {
  const [on, setOn] = useState(items[0][0]);
  useEffect(() => {
    const els = items.map(([id]) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver((es) => {
      const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setOn(vis[0].target.id);
    }, { rootMargin: "-90px 0px -65% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [items]);
  return (
    <nav className="docs-nav" aria-label="On this page">
      <p className="eyebrow">Docs</p>
      {items.map(([id, t]) => <a key={id} href={`#${id}`} className={on === id ? "on" : ""}>{t}</a>)}
    </nav>
  );
}
