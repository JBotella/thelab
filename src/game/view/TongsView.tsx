import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { boundsOf } from '@/core/geometry';
import { getEntityShapes } from '@/entities/registry';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { tongsTip } from './tongs';

/** m de cada brazo. */
const ARM = 0.5;

/** Las pinzas de crisol con las que se lleva una pieza: dos brazos que la abrazan por los lados. */
export function TongsView({ runtime }: { runtime: GameRuntime }) {
  const tongs = useRef<Group>(null);

  useFrame(({ camera }) => {
    const group = tongs.current;
    if (!group) return;
    const piece = runtime.carrying;
    group.visible = piece !== null;
    if (!piece) return;
    const { min, max } = boundsOf(getEntityShapes(piece));
    const half = Math.hypot(max[0] - min[0], max[2] - min[2]) / 2;
    group.position.copy(tongsTip(camera));
    group.quaternion.copy(camera.quaternion);
    group.children.forEach((arm, i) => {
      const side = i === 0 ? -1 : 1;
      arm.position.x = side * half;
      // Se juntan en la mano.
      arm.rotation.y = side * -Math.atan2(half - 0.012, ARM);
    });
  });

  return (
    <group ref={tongs} visible={false}>
      {[0, 1].map((i) => (
        <group key={i}>
          <mesh position={[0, 0, ARM / 2]} castShadow={false}>
            <boxGeometry args={[0.008, 0.014, ARM]} />
            <meshStandardMaterial color="#8b9296" roughness={0.35} metalness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
