"use client";
import dynamic from "next/dynamic";
import { useInView } from "motion/react";
import { useCallback, useRef, useState } from "react";
import { LINKS, SCREENS } from "@/lib/kirana-map";
import Phone, { type PhoneHandle } from "./Phone";
import { Title } from "./Sections";

const ScreenMap = dynamic(() => import("./ScreenMap"), { ssr: false });

export default function MapDemo() {
  const box = useRef<HTMLDivElement>(null);
  const near = useInView(box, { once: true, margin: "300px" });
  const phone = useRef<PhoneHandle>(null);
  const [active, setActive] = useState<string | null>(null);
  const [miss, setMiss] = useState(false);
  const pick = useCallback((id: string) => {
    setActive(id);
    setMiss(!phone.current?.open(id));
  }, []);
  const onScreen = useCallback((name: string) => setActive((a) => (a === name ? a : SCREENS.some((s) => s.id === name) ? name : a)), []);
  const name = SCREENS.find((s) => s.id === active)?.name;
  const out = LINKS.filter(([a]) => a === active).map(([, b]) => SCREENS.find((s) => s.id === b)?.name).filter(Boolean);

  return (
    <section className="mapdemo" id="map" ref={box}>
      <div className="wrap">
        <p className="eyebrow">The map, live</p>
        <Title>Every screen. *Every button.*</Title>
        <p className="lead">
          Every file carries a 3D map of the app: each screen a node, each button that leads somewhere a line. This is Instant Kirana&apos;s real map, as <code>npx onepeek map</code> found it: {SCREENS.length} screens, {LINKS.length} connections. <b>Drag to orbit. Click or tap a screen to open it on the phone.</b>
        </p>
        <div className="mapdemo-grid">
          <div className="map-stage">
            {near && <ScreenMap active={active} onPick={pick} />}
            <div className="map-hud">
              <span className="mono">{name ? `▸ ${name}` : "▸ pick a screen"}</span>
              {name && <span className="faint">{out.length ? `leads to ${out.slice(0, 4).join(", ")}${out.length > 4 ? "…" : ""}` : "no outgoing buttons"}</span>}
              {miss && <span className="faint">the phone is still loading…</span>}
            </div>
          </div>
          <div className="mapdemo-phone">{near && <Phone delay={300} ref={phone} onScreen={onScreen} />}</div>
        </div>
      </div>
    </section>
  );
}
