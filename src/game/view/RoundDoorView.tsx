import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';
import { DOME } from '@/game/level/dimensions';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { panelsAt } from '@/game/runtime/RoundDoor';
import { useSessionStore } from '@/state/sessionStore';

const PANELS = panelsAt(0);

/** La puerta corredera del planetario. Negra y mate: cerrada, no se ve más que el cielo. */
export function RoundDoorView({ runtime }: { runtime: GameRuntime }) {
  const leaf = useRef<Group>(null);
  useFrame(() => {
    const { domeDoor } = runtime;
    if (leaf.current) leaf.current.rotation.y = -domeDoor.slideAt(runtime.blend);
    if (domeDoor.takeObstructed())
      useSessionStore.setState({ notice: 'Hay algo en medio: la puerta vuelve a abrirse.' });
  });
  return (
    <group ref={leaf} position={[DOME.x, 0, DOME.z]}>
      {PANELS.map(({ shape, position, rotation }, k) => (
        <mesh key={k} position={position} quaternion={rotation} castShadow receiveShadow>
          <boxGeometry
            args={shape.kind === 'box' ? [shape.width, shape.height, shape.depth] : undefined}
          />
          <meshStandardMaterial color="#050506" roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}
