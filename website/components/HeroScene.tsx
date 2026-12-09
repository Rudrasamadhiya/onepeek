"use client";
import { Canvas, useFrame } from "@react-three/fiber";
import { Float, RoundedBox, Sparkles } from "@react-three/drei";
import { useMemo, useRef } from "react";
import type { Group } from "three";

// Phone-shaped glass panels drifting in depth: the app's screens, before they become one file.
function Screens() {
  const group = useRef<Group>(null);
  const cards = useMemo(() => {
    const r = (a: number, b: number) => a + Math.random() * (b - a);
    return Array.from({ length: 16 }, (_, i) => ({
      pos: [r(-7, 7), r(-3.6, 3.6), r(-9, -1.5)] as [number, number, number],
      rot: [r(-0.4, 0.4), r(-0.7, 0.7), r(-0.25, 0.25)] as [number, number, number],
      s: r(0.55, 1.05),
      hot: i % 4 === 0,
    }));
  }, []);
  useFrame(({ pointer }, dt) => {
    const g = group.current;
    if (!g) return;
    g.rotation.y += (pointer.x * 0.25 - g.rotation.y) * Math.min(1, dt * 2);
    g.rotation.x += (-pointer.y * 0.15 - g.rotation.x) * Math.min(1, dt * 2);
  });
  return (
    <group ref={group}>
      {cards.map((c, i) => (
        <Float key={i} speed={0.9 + (i % 5) * 0.2} rotationIntensity={0.5} floatIntensity={1.1}>
          <group position={c.pos} rotation={c.rot} scale={c.s}>
            <RoundedBox args={[1, 2.05, 0.04]} radius={0.12} smoothness={4}>
              <meshStandardMaterial color={c.hot ? "#ff6b3d" : "#2a2420"} emissive={c.hot ? "#ff6b3d" : "#1a1310"} emissiveIntensity={c.hot ? 0.55 : 0.25} metalness={0.3} roughness={0.35} transparent opacity={c.hot ? 0.9 : 0.75} />
            </RoundedBox>
            {/* a hint of UI on each screen */}
            <mesh position={[0, 0.62, 0.025]}><planeGeometry args={[0.72, 0.36]} /><meshBasicMaterial color={c.hot ? "#ffd2b8" : "#4a3d34"} transparent opacity={0.65} /></mesh>
            <mesh position={[0, 0.12, 0.025]}><planeGeometry args={[0.72, 0.1]} /><meshBasicMaterial color="#6b5a4d" transparent opacity={0.5} /></mesh>
            <mesh position={[0, -0.06, 0.025]}><planeGeometry args={[0.5, 0.1]} /><meshBasicMaterial color="#6b5a4d" transparent opacity={0.4} /></mesh>
            <mesh position={[0, -0.7, 0.025]}><planeGeometry args={[0.72, 0.16]} /><meshBasicMaterial color={c.hot ? "#1a0a04" : "#ff6b3d"} transparent opacity={0.6} /></mesh>
          </group>
        </Float>
      ))}
    </group>
  );
}

export default function HeroScene() {
  return (
    <Canvas camera={{ position: [0, 0, 6], fov: 50 }} dpr={[1, 1.75]} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.6} />
      <pointLight position={[4, 3, 4]} intensity={40} color="#ffb547" />
      <pointLight position={[-5, -2, 2]} intensity={25} color="#ff6b3d" />
      <Screens />
      <Sparkles count={70} scale={[16, 8, 8]} size={2.2} speed={0.35} color="#ffb547" opacity={0.6} />
    </Canvas>
  );
}
