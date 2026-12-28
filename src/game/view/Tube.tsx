import { DoubleSide } from 'three';
import type { Rig } from '@/systems/astronomy/optics';

const ALONG: [number, number, number] = [Math.PI / 2, 0, 0];

function Ring({ radius, at }: { radius: number; at: number }) {
  return (
    <mesh rotation={ALONG} position={[0, 0, at]} castShadow>
      <cylinderGeometry args={[radius, radius, 0.035, 40, 1, true]} />
      <meshStandardMaterial color="#ff7a1a" roughness={0.5} side={DoubleSide} />
    </mesh>
  );
}

function Dark({
  radius,
  length,
  position,
  rotation = ALONG,
}: {
  radius: number;
  length: number;
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  return (
    <mesh rotation={rotation} position={position} castShadow>
      <cylinderGeometry args={[radius, radius, length, 32]} />
      <meshStandardMaterial color="#22282c" roughness={0.55} />
    </mesh>
  );
}

/** m de radio y de largo del tubo, por fuera. Los de espejo y lente doblan la luz: son cortos. */
export function sizeOf({ tube, aperture, focal }: Rig): { radius: number; length: number } {
  const isFolded = tube === 'cassegrain' || tube === 'maksutov';
  const long = isFolded ? Math.max(aperture * 2, focal * 0.2) : focal;
  return {
    radius: Math.max((aperture / 2000) * 1.15, 0.035),
    // En el patio no cabe más.
    length: Math.min(Math.max(long / 1000, 0.25), 2.4),
  };
}

/** El tubo elegido, a su tamaño de verdad. Apunta hacia +Z; gira en su origen. */
export function Tube({ rig }: { rig: Rig }) {
  const { radius, length } = sizeOf(rig);
  const front = length * 0.55;
  const back = front - length;
  const isNewton = rig.tube === 'newton';
  const hasLens = rig.tube === 'achromat' || rig.tube === 'apo';
  return (
    <>
      <mesh rotation={ALONG} position={[0, 0, (front + back) / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[radius, radius, length, 40, 1, true]} />
        <meshStandardMaterial color="#e7ebe8" roughness={0.35} side={DoubleSide} />
      </mesh>
      {[front - 0.02, back + 0.02, 0.1, -0.1].map((at) => (
        <Ring key={at} radius={radius * 1.04} at={at} />
      ))}
      <Dark radius={radius} length={0.03} position={[0, 0, back]} />
      {isNewton ? (
        <>
          <mesh rotation={ALONG} position={[0, 0, back + 0.05]}>
            <cylinderGeometry args={[radius * 0.9, radius * 0.9, 0.03, 40]} />
            <meshStandardMaterial color="#dfe9f2" roughness={0.05} metalness={1} />
          </mesh>
          <Dark radius={radius * 0.25} length={0.05} position={[0, 0, front - radius]} />
          <Dark
            radius={0.03}
            length={0.12}
            position={[0, radius + 0.05, front - radius]}
            rotation={[0, 0, 0]}
          />
        </>
      ) : (
        <>
          {/* La lente de delante, y el ocular en codo por detrás. */}
          <mesh rotation={ALONG} position={[0, 0, front - 0.03]}>
            <cylinderGeometry args={[radius * 0.97, radius * 0.97, 0.01, 40]} />
            <meshPhysicalMaterial
              color={rig.tube === 'apo' ? '#6f8f6a' : '#5c7fa6'}
              roughness={0.05}
              transparent
              opacity={0.5}
            />
          </mesh>
          {!hasLens && (
            <Dark radius={radius * 0.33} length={0.03} position={[0, 0, front - 0.02]} />
          )}
          <Dark radius={0.028} length={0.14} position={[0, 0, back - 0.07]} />
          <Dark
            radius={0.024}
            length={0.12}
            position={[0, 0.05, back - 0.13]}
            rotation={[0, 0, 0]}
          />
        </>
      )}
      <Dark radius={0.02} length={0.2} position={[radius * 0.7, radius * 0.7 + 0.04, 0.1]} />
    </>
  );
}
