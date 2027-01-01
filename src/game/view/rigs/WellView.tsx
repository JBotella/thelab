import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  DoubleSide,
  LatheGeometry,
  Vector2,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
} from 'three';
import { WELL } from '@/game/level/exhibits';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { depthAt } from '@/game/runtime/rigs/Well';
import { Trail } from './trail';

const MASSES = [1, 2, 0.5] as const;
/** La pared del pozo para esa masa. */
function funnel(mass: number): LatheGeometry {
  const points = Array.from({ length: 48 }, (_, i) => {
    // Más juntos cerca del centro, que es donde más baja.
    const away = 0.03 + (WELL.radius - 0.03) * (i / 47) ** 1.7;
    return new Vector2(away, -depthAt(away / WELL.unit, mass));
  });
  return new LatheGeometry(points, 56);
}

/** El pozo, su cuadrícula, la estrella del fondo y el planeta que da vueltas por la pared. */
export function WellView({ runtime }: { runtime: GameRuntime }) {
  const funnels = useMemo(() => MASSES.map(funnel), []);
  const trail = useMemo(() => new Trail(1400), []);
  useEffect(
    () => () => {
      trail.dispose();
      funnels.forEach((one) => one.dispose());
    },
    [trail, funnels],
  );
  const walls = useRef<(Group | null)[]>([]);
  const planet = useRef<Mesh>(null);
  const star = useRef<Mesh>(null);

  useFrame(() => {
    const rig = runtime.rigs.well;
    const { mass, color } = rig.star;
    walls.current.forEach((wall, i) => {
      if (wall) wall.visible = MASSES[i] === mass;
    });
    if (star.current) {
      star.current.position.y = -depthAt(0, mass) + 0.02;
      star.current.scale.setScalar(0.05 * Math.cbrt(mass));
      (star.current.material as MeshBasicMaterial).color.set(color);
    }
    const now = rig.planet;
    if (planet.current) {
      planet.current.visible = now !== null;
      if (now)
        planet.current.position.set(
          now.x * WELL.unit,
          -depthAt(Math.hypot(now.x, now.z), mass) + 0.028,
          now.z * WELL.unit,
        );
    }
    if (rig.watches(runtime.eye) && rig.trail.length > 1)
      trail.draw(rig.trail, '#bdf2ff', ([x, z]) => [
        x * WELL.unit,
        -depthAt(Math.hypot(x, z), mass) + 0.012,
        z * WELL.unit,
      ]);
    trail.show(rig.trail.length > 1 ? rig.trail.length : null);
  });

  return (
    <group position={[WELL.x, WELL.y, WELL.z]}>
      {funnels.map((geometry, i) => (
        <group
          key={MASSES[i]}
          ref={(one) => {
            walls.current[i] = one;
          }}
        >
          <mesh geometry={geometry} receiveShadow>
            <meshStandardMaterial
              color="#0e3a46"
              roughness={0.6}
              metalness={0.2}
              side={DoubleSide}
            />
          </mesh>
          <mesh geometry={geometry} position={[0, 0.003, 0]}>
            <meshBasicMaterial color="#5fb9c9" wireframe transparent opacity={0.16} />
          </mesh>
        </group>
      ))}
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[WELL.radius, 0.035, 12, 64]} />
        <meshStandardMaterial color="#e76624" roughness={0.45} metalness={0.3} />
      </mesh>
      <mesh ref={star}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshBasicMaterial toneMapped={false} />
      </mesh>
      <mesh ref={planet} castShadow>
        <sphereGeometry args={[0.028, 22, 16]} />
        <meshStandardMaterial color="#4aa3ff" roughness={0.4} emissive="#123a66" />
      </mesh>
      <primitive object={trail.line} />
    </group>
  );
}
