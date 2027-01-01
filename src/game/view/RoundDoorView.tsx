import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { DOME } from '@/game/level/dimensions';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { panelsAt } from '@/game/runtime/RoundDoor';
import { useSessionStore } from '@/state/sessionStore';

const PANELS = panelsAt(0);

/** Las puertas correderas del planetario. */
export function RoundDoorView({ runtime }: { runtime: GameRuntime }) {
  const leaves = useRef<(Group | null)[]>([]);
  useFrame(() => {
    runtime.domeDoors.forEach((door, i) => {
      const leaf = leaves.current[i];
      if (leaf) leaf.rotation.y = -(door.angle + door.slideAt(runtime.blend));
      if (door.takeObstructed())
        useSessionStore.setState({ notice: 'Hay algo en medio: la puerta vuelve a abrirse.' });
    });
  });
  return runtime.domeDoors.map(({ angle }, i) => (
    <group
      key={angle}
      ref={(one) => {
        leaves.current[i] = one;
      }}
      position={[DOME.x, 0, DOME.z]}
    >
      {PANELS.map(({ shape, position, rotation }, k) => (
        <mesh key={k} position={position} quaternion={rotation} castShadow receiveShadow>
          <boxGeometry
            args={shape.kind === 'box' ? [shape.width, shape.height, shape.depth] : undefined}
          />
          <meshStandardMaterial color="#e76624" roughness={0.55} metalness={0.25} />
        </mesh>
      ))}
    </group>
  ));
}
