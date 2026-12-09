"use client";
import { useState } from "react";

export default function CodeBlock({ code, label = "terminal" }: { code: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="codeblock">
      <div className="codeblock-bar">
        <span>{label}</span>
        <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(code.replace(/^\$ /gm, "")); setDone(true); setTimeout(() => setDone(false), 1400); } catch {} }}>
          {done ? "Copied" : "Copy"}
        </button>
      </div>
      <pre><code>{code}</code></pre>
    </div>
  );
}
