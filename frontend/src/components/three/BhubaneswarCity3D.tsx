import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

function CityScene({ reducedMotion }: { reducedMotion: boolean }) {
  const groupRef = useRef<THREE.Group>(null);

  const buildings = useMemo(() => {
    const items: Array<{ x: number; z: number; h: number; w: number; d: number; accent: boolean }> = [];
    for (let gx = -4; gx <= 4; gx++) {
      for (let gz = -4; gz <= 4; gz++) {
        // Leave central arterial cross-roads open
        if (gx === 0 || gz === 0) continue;
        const dist = Math.hypot(gx, gz);
        const h = Math.max(0.4, 2.8 - dist * 0.38 + ((Math.abs(gx * 7 + gz * 13) % 5) * 0.28));
        items.push({
          x: gx * 1.15,
          z: gz * 1.15,
          h,
          w: 0.72,
          d: 0.72,
          accent: (Math.abs(gx + gz) % 4 === 0),
        });
      }
    }
    return items;
  }, []);

  const beacons = useMemo(
    () => [
      { x: -1.15, z: -1.15, color: "#06B6D4" },
      { x: 2.3, z: -1.15, color: "#14B8A6" },
      { x: -2.3, z: 2.3, color: "#F59E0B" },
      { x: 1.15, z: 2.3, color: "#EF4444" },
    ],
    []
  );

  useFrame((state) => {
    if (!groupRef.current || reducedMotion) return;
    groupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.18) * 0.35 + 0.55;
  });

  return (
    <>
      <ambientLight intensity={0.45} />
      <directionalLight position={[8, 14, 8]} intensity={1.1} color="#E0F2FE" />
      <pointLight position={[0, 5, 0]} intensity={1.4} color="#06B6D4" />

      <group ref={groupRef} rotation={[0, 0.55, 0]}>
        {/* Ground plane */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
          <planeGeometry args={[14, 14]} />
          <meshStandardMaterial color="#070B14" roughness={0.9} />
        </mesh>

        {/* Arterial Roads */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0, 0]}>
          <planeGeometry args={[12, 0.9]} />
          <meshStandardMaterial color="#1E293B" emissive="#0EA5E9" emissiveIntensity={0.08} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
          <planeGeometry args={[0.9, 12]} />
          <meshStandardMaterial color="#1E293B" emissive="#14B8A6" emissiveIntensity={0.08} />
        </mesh>

        {/* Stylized City Blocks */}
        {buildings.map((b, idx) => (
          <mesh key={idx} position={[b.x, b.h / 2, b.z]}>
            <boxGeometry args={[b.w, b.h, b.d]} />
            <meshStandardMaterial
              color={b.accent ? "#164E63" : "#0F172A"}
              emissive={b.accent ? "#06B6D4" : "#1E293B"}
              emissiveIntensity={b.accent ? 0.35 : 0.12}
              metalness={0.3}
              roughness={0.5}
            />
          </mesh>
        ))}

        {/* Civic Activity Beacons */}
        {beacons.map((b, idx) => (
          <group key={idx} position={[b.x, 0.15, b.z]}>
            <mesh position={[0, 1.4, 0]}>
              <cylinderGeometry args={[0.04, 0.04, 2.8, 12]} />
              <meshBasicMaterial color={b.color} transparent opacity={0.7} />
            </mesh>
            <mesh position={[0, 2.85, 0]}>
              <sphereGeometry args={[0.14, 16, 16]} />
              <meshBasicMaterial color={b.color} />
            </mesh>
          </group>
        ))}
      </group>
    </>
  );
}

export function BhubaneswarCity3D() {
  const [supported, setSupported] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
      if (!gl) setSupported(false);
    } catch {
      setSupported(false);
    }
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setReducedMotion(true);
    }
  }, []);

  if (!supported) {
    return (
      <div className="flex h-full w-full items-center justify-center rounded-2xl border border-cyan-500/20 bg-gradient-to-br from-[#0B1220] via-[#0F172A] to-[#082F49] p-6 text-center">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
            Bhubaneswar Digital Twin
          </p>
          <p className="text-sm text-slate-300">
            67 Municipal Wards • Real-Time Civic &amp; Emergency Telemetry
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-hidden rounded-2xl border border-cyan-500/20 bg-[#070B14]">
      <Canvas camera={{ position: [7, 5.5, 7], fov: 42 }}>
        <CityScene reducedMotion={reducedMotion} />
      </Canvas>
    </div>
  );
}
