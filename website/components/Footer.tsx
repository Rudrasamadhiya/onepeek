import Link from "next/link";
import { GITHUB, NPM, VERSION, asset } from "@/lib/site";

const COLS = [
  { h: "Product", l: [["Live demo", "/#demo"], ["3D map", "/#map"], ["How it works", "/#how"], ["Features", "/#features"], ["Data sources", "/#data"]] },
  { h: "Docs", l: [["Quick start", "/docs/#quick-start"], ["Commands", "/docs/#commands"], ["Options", "/docs/#options"], ["Recording data", "/docs/#record"], ["Troubleshooting", "/docs/#troubleshooting"]] },
  { h: "Project", l: [["GitHub", GITHUB], ["npm", NPM], ["Report an issue", `${GITHUB}/issues`], ["MIT license", `${GITHUB}/blob/main/LICENSE`]] },
];

export default function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <Link className="brand" href="/"><img src={asset("/icon.svg")} alt="" width={26} height={26} />onepeek</Link>
          <p>Your whole React Native or Expo app in one HTML file. Open source, made by <a href="https://github.com/Rudrasamadhiya">Rudra Samadhiya</a>.</p>
          <p className="mono faint">v{VERSION} · MIT</p>
        </div>
        {COLS.map((c) => (
          <div key={c.h} className="footer-col">
            <h4>{c.h}</h4>
            {c.l.map(([t, h]) => (h.startsWith("http") ? <a key={t} href={h}>{t}</a> : <Link key={t} href={h}>{t}</Link>))}
          </div>
        ))}
      </div>
      <div className="wrap footer-base"><span>© 2026 onepeek contributors.</span><span>React Native and Expo are trademarks of their owners. Not affiliated with Meta or Expo.</span></div>
    </footer>
  );
}
