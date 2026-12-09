"use client";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { LINKS, SCREENS } from "@/lib/kirana-map";

const R = 3.1;
// Screens spread evenly over a sphere (golden spiral), the same idea as the map inside each file.
function layout() {
  const n = SCREENS.length;
  const pos: Record<string, THREE.Vector3> = {};
  SCREENS.forEach((s, i) => {
    const y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    pos[s.id] = new THREE.Vector3(Math.cos(a) * r * R, y * R * 0.85, Math.sin(a) * r * R);
  });
  return pos;
}

function Edge({ a, b, hot }: { a: THREE.Vector3; b: THREE.Vector3; hot: boolean }) {
  const ref = useRef<{ material: { dashOffset: number } }>(null);
  const mid = a.clone().add(b).multiplyScalar(0.5).multiplyScalar(1.18);
  const pts = useMemo(() => new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(24), [a, b, mid]);
  useFrame((_, dt) => { if (ref.current) ref.current.material.dashOffset -= dt * (hot ? 1.6 : 0.5); });
  return (
    <Line
      ref={ref as never}
      points={pts}
      color={hot ? "#ffb547" : "#ff6b3d"}
      lineWidth={hot ? 2.4 : 1}
      dashed
      dashSize={0.18}
      gapSize={0.1}
      transparent
      opacity={hot ? 1 : 0.38}
    />
  );
}

function Node({ id, name, p, active, hover, onHover, onPick }: { id: string; name: string; p: THREE.Vector3; active: boolean; hover: boolean; onHover: (id: string | null) => void; onPick: (id: string) => void }) {
  const m = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    const t = active ? 1.7 : hover ? 1.45 : 1;
    if (m.current) m.current.scale.lerp(new THREE.Vector3(t, t, t), Math.min(1, dt * 8));
  });
  return (
    <group position={p}>
      <mesh
        ref={m}
        onPointerOver={(e) => { e.stopPropagation(); onHover(id); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { onHover(null); document.body.style.cursor = ""; }}
        onClick={(e) => { e.stopPropagation(); onPick(id); }}
      >
        <sphereGeometry args={[0.17, 32, 32]} />
        <meshStandardMaterial color={active ? "#ffb547" : "#ff6b3d"} emissive={active ? "#ffb547" : "#ff6b3d"} emissiveIntensity={active || hover ? 1.4 : 0.55} roughness={0.3} />
      </mesh>
      <Html center distanceFactor={9} position={[0, -0.36, 0]} className={`map-label ${active ? "on" : ""}`} zIndexRange={[10, 0]}>
        {name}
      </Html>
    </group>
  );
}

export default function ScreenMap({ active, onPick }: { active: string | null; onPick: (id: string) => void }) {
  const pos = useMemo(layout, []);
  const [hover, setHover] = useState<string | null>(null);
  const [touch, setTouch] = useState(false);
  useEffect(() => setTouch(matchMedia("(hover: none)").matches), []);
  const focus = hover ?? active;
  return (
    <Canvas camera={{ position: [0, 0.6, 8.2], fov: 48 }} dpr={[1, 1.75]} gl={{ alpha: true, antialias: true }}>
      <ambientLight intensity={0.5} />
      <pointLight position={[5, 5, 5]} intensity={60} color="#ffb547" />
      {LINKS.map(([a, b]) => <Edge key={a + b} a={pos[a]} b={pos[b]} hot={a === focus || b === focus} />)}
      {SCREENS.map((s) => <Node key={s.id} id={s.id} name={s.name} p={pos[s.id]} active={active === s.id} hover={hover === s.id} onHover={setHover} onPick={onPick} />)}
      <OrbitControls enableZoom={false} enablePan={false} enableRotate={!touch} autoRotate={!hover} autoRotateSpeed={0.7} rotateSpeed={0.6} />
    </Canvas>
  );
}
