import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { DoubleSide, Quaternion, Vector3, type Group } from 'three';
import type { Vec3 } from '@/core/math';
import type { ParachuteReading } from '@/systems/flight/Parachute';

const UP = new Vector3(0, 1, 0);

/** Gajos de la campana, y m de cuerda por cada metro de radio. */
const GORES = 12;
const LINES = 1.7;
/** Parte de esfera que forma la campana. */
const CAP = Math.PI * 0.42;

/** La campana de un paracaídas y sus cuerdas. No choca con nada: solo se dibuja. */
export function Canopy({
  radius,
  read,
}: {
  radius: number;
  /** Cómo está ahora, y de dónde cuelga. */
  read: () => (ParachuteReading & { readonly position: Vec3 }) | null;
}) {
  const root = useRef<Group>(null);
  const toward = useMemo(() => new Vector3(0, 1, 0), []);
  const wanted = useMemo(() => new Quaternion(), []);
  // Con el borde en la altura 0 y radio 1.
  const globe = 1 / Math.sin(CAP);
  const rim = Math.cos(CAP) * globe;

  useFrame((_, delta) => {
    const group = root.current;
    if (!group) return;
    const reading = read();
    const inflation = reading?.inflation ?? 0;
    group.visible = inflation > 0.02;
    if (!group.visible) return;
    group.position.set(...reading!.position);
    wanted.setFromUnitVectors(UP, toward.set(...reading!.toward));
    group.quaternion.slerp(wanted, Math.min(1, delta * 6));
    // Primero sale estirado, y después se llena.
    const width = radius * (0.12 + 0.88 * inflation);
    group.scale.set(width, radius * Math.min(1, 0.3 + inflation), width);
  });

  const lines = useMemo(
    () =>
      new Float32Array(
        Array.from({ length: GORES }, (_, i) => {
          const angle = (i / GORES) * Math.PI * 2;
          return [0, 0, 0, Math.cos(angle), LINES, Math.sin(angle)];
        }).flat(),
      ),
    [],
  );
  return (
    <group ref={root} visible={false}>
      <group position={[0, LINES - rim, 0]}>
        {Array.from({ length: GORES }, (_, i) => (
          <mesh key={i} castShadow>
            <sphereGeometry
              args={[
                globe,
                4,
                10,
                (i / GORES) * Math.PI * 2,
                (Math.PI * 2) / GORES,
                0.05,
                CAP - 0.05,
              ]}
            />
            <meshStandardMaterial
              color={i % 2 ? '#f4f1e6' : '#ff7a1a'}
              roughness={0.9}
              side={DoubleSide}
            />
          </mesh>
        ))}
      </group>
      <lineSegments frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[lines, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color="#dfe5e6" />
      </lineSegments>
    </group>
  );
}
