import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Color, Vector3, type Group } from 'three';
import { effects } from '@/engine/rendering/effects';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { torchOf, type TorchModel } from '@/systems/thermal/furnace';
import { FollowPiece } from './FollowPiece';

/** Lo más que se acorta la llama al chocar con algo: el resto lo rodea. */
const SHORTEST = 0.35;
/** De fuera adentro: cuánto de largo, cuánto de ancho, y lo revuelta que va. */
const LAYERS = [
  { color: new Color('#1f4dff'), long: 1, wide: 1.5, opacity: 0.55, worn: 0.45 },
  { color: new Color('#2f86ff'), long: 0.65, wide: 1, opacity: 0.7, worn: 0.2 },
  { color: new Color('#a8dcff'), long: 0.32, wide: 0.6, opacity: 1, worn: 0.04 },
] as const;
const [mouth, way] = [new Vector3(), new Vector3()];

/** La llama azul de un soplete, con su dardo claro, que se aplasta contra lo que calienta. Sale hacia +X. */
export function FlameCones({
  id,
  model: { reach, radius },
  runtime,
}: {
  id: string;
  model: TorchModel;
  runtime: GameRuntime;
}) {
  const ref = useRef<Group>(null);
  useFrame(() => {
    const group = ref.current;
    const flame = group && runtime.flameOf(id);
    if (!flame) return;
    group.updateWorldMatrix(true, false);
    mouth.setFromMatrixPosition(group.matrixWorld);
    const length = Math.max(SHORTEST, Math.min(1, flame.length / reach));
    for (const [seed, { color, long, wide, opacity, worn }] of LAYERS.entries()) {
      way.set(1, 0, 0).transformDirection(group.matrixWorld);
      way.multiplyScalar(reach * long * length);
      effects.jet(mouth, way, radius * wide * (1 + (1 - length) * 0.8), {
        color,
        opacity,
        worn,
        seed: seed * 0.31,
      });
    }
  });
  return <group ref={ref} />;
}

function Flame({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const model = torchOf(entity)!;
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <group position={model.nozzle}>
        <FlameCones id={entity.id} model={model} runtime={runtime} />
      </group>
    </FollowPiece>
  );
}

export function TorchView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const torches = useMemo(() => Object.values(entities).filter(torchOf), [entities]);
  return torches.map((entity) => <Flame key={entity.id} entity={entity} runtime={runtime} />);
}
