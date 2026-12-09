import type { NextConfig } from "next";

// Served from GitHub Pages at /onepeek, so production paths need that prefix.
const base = process.env.NODE_ENV === "production" ? "/onepeek" : "";

const config: NextConfig = {
  output: "export",
  basePath: base,
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE: base },
  turbopack: { root: __dirname },
};

export default config;
