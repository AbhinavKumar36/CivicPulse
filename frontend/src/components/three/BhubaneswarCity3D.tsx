import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

function BrightCityScene({ reducedMotion }: { reducedMotion: boolean }) {
  const groupRef = useRef<THREE.Group>(null);

  const blocks = useMemo(() => {
    const items: Array<{ x: number; z: number; h: number; isPark: boolean; isCivic: boolean }> = [];
    for (let gx = -4; gx <= 4; gx++) {
      for (let gz = -4; gz <= 4; gz++) {
        if (gx === 0 || gz === 0) continue;
        const dist = Math.hypot(gx, gz);
        const isPark = (Math.abs(gx) === 2 && Math.abs(gz) === 2) || (gx === -3 && gz === 1);
        const isCivic = (gx === 1 && gz === 1) || (gx === -1 && gz === -1);
        const h = isPark ? 0.12 : Math.max(0.45, 2.5 - dist * 0.34 + ((Math.abs(gx * 5 + gz * 9) % 4) * 0.25));
        items.push({ x: gx * 1.15, z: gz * 1.15, h, isPark, isCivic });
      }
    }
    return items;
  }, []);

  const beacons = useMemo(
    () => [
      { x: 1.15, z: 1.15, color: "#2563EB" },
      { x: -2.3, z: 2.3, color: "#16A34A" },
      { x: 2.3, z: -1.15, color: "#16A34A" },
      { x: -1.15, z: -2.3, color: "#D97706" },
    ],
    []
  );

  useFrame((state) => {
    if (!groupRef.current || reducedMotion) return;
    groupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.16) * 0.32 + 0.55;
  });

  return (
    <>
      <ambientLight intensity={0.85} />
      <directionalLight position={[8, 15, 10]} intensity={1.2} color="#FFFFFF" />
      <directionalLight position={[-6, 8, -6]} intensity={0.45} color="#DCFCE7" />

      <group ref={groupRef} rotation={[0, 0.55, 0]}>
        {/* Clean Light Campus Ground */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
          <planeGeometry args={[14, 14]} />
          <meshStandardMaterial color="#ECFEFF" roughness={0.95} />
        </mesh>

        {/* Arterial Roads */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0, 0]}>
          <planeGeometry args={[12, 0.85]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.8} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
          <planeGeometry args={[0.85, 12]} />
          <meshStandardMaterial color="#CBD5E1" roughness={0.8} />
        </mesh>

        {/* Buildings & Green Parks */}
        {blocks.map((b, idx) =>
          b.isPark ? (
            <group key={idx} position={[b.x, 0, b.z]}>
              <mesh position={[0, 0.06, 0]}>
                <boxGeometry args={[0.82, 0.12, 0.82]} />
                <meshStandardMaterial color="#BBF7D0" roughness={0.8} />
              </mesh>
              <mesh position={[0, 0.32, 0]}>
                <coneGeometry args={[0.26, 0.45, 8]} />
                <meshStandardMaterial color="#16A34A" roughness={0.7} />
              </mesh>
            </group>
          ) : (
            <mesh key={idx} position={[b.x, b.h / 2, b.z]}>
              <boxGeometry args={[0.72, b.h, 0.72]} />
              <meshStandardMaterial
                color={b.isCivic ? "#2563EB" : "#FFFFFF"}
                roughness={0.35}
                metalness={0.08}
              />
            </mesh>
          )
        )}

        {/* Civic Activity Beacons */}
        {beacons.map((b, idx) => (
          <group key={idx} position={[b.x, 0.2, b.z]}>
            <mesh position={[0, 1.35, 0]}>
              <cylinderGeometry args={[0.035, 0.035, 2.7, 12]} />
              <meshBasicMaterial color={b.color} transparent opacity={0.65} />
            </mesh>
            <mesh position={[0, 2.75, 0]}>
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
      <div className="flex h-full w-full items-center justify-center rounded-2xl border border-emerald-200 bg-gradient-to-br from-blue-50 via-white to-emerald-50 p-6 text-center">
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-widest text-civic-emerald">
            Bhubaneswar Smart City Digital Twin
          </p>
          <p className="text-sm text-secondary-text">
            67 Municipal Wards • Live Civic Intelligence &amp; Emergency Coordination
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-blue-50 via-white to-emerald-50 shadow-sm">
      <Canvas camera={{ position: [7, 5.5, 7], fov: 42 }}>
        <BrightCityScene reducedMotion={reducedMotion} />
      </Canvas>
    </div>
  );
}
