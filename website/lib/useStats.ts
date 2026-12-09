"use client";
import { useEffect, useState } from "react";
import { PKG, REPO } from "./site";

export type Stats = { year?: number; month?: number; week?: number; stars?: number; version?: string; loaded: boolean };

const KEY = "op-stats-v1";
let shared: Promise<Stats> | null = null;

async function load(): Promise<Stats> {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (c && Date.now() - c.at < 30 * 60e3) return { ...c, loaded: true };
  } catch {}
  const get = (u: string) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [y, m, w, repo, meta] = await Promise.all([
    get(`https://api.npmjs.org/downloads/point/last-year/${PKG}`),
    get(`https://api.npmjs.org/downloads/point/last-month/${PKG}`),
    get(`https://api.npmjs.org/downloads/point/last-week/${PKG}`),
    get(`https://api.github.com/repos/${REPO}`),
    get(`https://registry.npmjs.org/${PKG}/latest`),
  ]);
  const s: Stats = { loaded: true };
  if (y && typeof y.downloads === "number") s.year = y.downloads;
  if (m && typeof m.downloads === "number") s.month = m.downloads;
  if (w && typeof w.downloads === "number") s.week = w.downloads;
  if (repo && typeof repo.stargazers_count === "number") s.stars = repo.stargazers_count;
  if (meta && typeof meta.version === "string") s.version = meta.version;
  try { localStorage.setItem(KEY, JSON.stringify({ ...s, at: Date.now() })); } catch {}
  return s;
}

// Live npm and GitHub numbers, fetched once per page and cached for 30 minutes.
export function useStats(): Stats {
  const [s, set] = useState<Stats>({ loaded: false });
  useEffect(() => {
    shared ??= load();
    shared.then(set);
  }, []);
  return s;
}
