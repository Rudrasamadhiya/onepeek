import type { NextConfig } from "next";
import { createHash } from "crypto";
import { readFileSync } from "fs";

// Each demo file is linked with a hash of its contents, so a rebuilt demo is never
// served from a browser's cache of the old one.
const ver = (f: string) => { try { return createHash("sha1").update(readFileSync(`public/demo/${f}`)).digest("hex").slice(0, 10); } catch { return "0"; } };

// Served from GitHub Pages at /onepeek, so production paths need that prefix.
const base = process.env.NODE_ENV === "production" ? "/onepeek" : "";

const config: NextConfig = {
  output: "export",
  basePath: base,
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE: base, NEXT_PUBLIC_DEMO_V: ver("instant-kirana.html"), NEXT_PUBLIC_DEMO_MAP_V: ver("instant-kirana-map.html") },
  turbopack: { root: __dirname },
};

export default config;
