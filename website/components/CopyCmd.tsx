"use client";
import { useState } from "react";

export default function CopyCmd({ cmd, className = "" }: { cmd: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className={`cmd ${className}`}>
      <span className="cmd-p" aria-hidden="true">$</span>
      <code>{cmd}</code>
      <button
        type="button"
        className="cmd-copy"
        aria-label="Copy command"
        onClick={async () => {
          try { await navigator.clipboard.writeText(cmd); setDone(true); setTimeout(() => setDone(false), 1400); } catch {}
        }}
      >
        {done ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
