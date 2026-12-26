import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import type { TorchModel } from '@/systems/thermal/furnace';
import { FollowPiece } from './FollowPiece';

const modelOf = ({ type, params }: EntityRecord): TorchModel | null => {
  const model = getPart(type).chemical?.(params);
  return model?.kind === 'torch' ? model : null;
};

/** Lo más que se acorta la llama al chocar con algo: el resto lo rodea. */
const SHORTEST = 0.35;

/** La llama azul de un soplete, con su dardo claro, que se aplasta contra lo que calienta. */
function Flame({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const { nozzle, reach, radius } = modelOf(entity)!;
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const group = ref.current;
    if (!group) return;
    const flame = runtime.flameOf(entity.id);
    group.visible = flame !== null;
    if (!flame) return;
    const time = clock.elapsedTime;
    const flicker = 1 + Math.sin(time * 61) * 0.04 + Math.sin(time * 97) * 0.03;
    const length = Math.max(SHORTEST, Math.min(1, flame.length / reach));
    group.scale.set(length * flicker, 1 + (1 - length) * 0.8, 1 + (1 - length) * 0.8);
  });
  const cone = (wide: number, long: number, color: string, opacity: number) => (
    <mesh position={[long / 2, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
      <coneGeometry args={[wide, long, 16, 1, true]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={opacity}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <group ref={ref} position={nozzle} visible={false}>
        {cone(radius, reach, '#1f4dff', 0.4)}
        {cone(radius * 0.7, reach * 0.65, '#2f86ff', 0.55)}
        {cone(radius * 0.4, reach * 0.3, '#c9ecff', 0.95)}
      </group>
    </FollowPiece>
  );
}

export function TorchView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const torches = useMemo(() => Object.values(entities).filter(modelOf), [entities]);
  return torches.map((entity) => <Flame key={entity.id} entity={entity} runtime={runtime} />);
}
