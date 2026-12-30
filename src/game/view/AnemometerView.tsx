import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import type { ApparatusModel } from '@/entities/apparatus';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { Anemometer } from '@/systems/apparatus';
import { FollowPiece } from './FollowPiece';
import { ShapesMesh } from './ShapesMesh';

type Model = Extract<ApparatusModel, { kind: 'anemometer' }>;

/** Las cazoletas, que giran, y la veleta, que se vuelve. */
function Head({
  entity,
  model,
  runtime,
}: {
  entity: EntityRecord;
  model: Model;
  runtime: GameRuntime;
}) {
  const cups = useRef<Group>(null);
  const vane = useRef<Group>(null);
  useFrame(() => {
    const meter = runtime.apparatusOf(entity.id);
    if (!(meter instanceof Anemometer)) return;
    if (cups.current) cups.current.rotation.y = meter.angle;
    if (vane.current) vane.current.rotation.y = meter.yaw;
  });
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <group position={model.hub}>
        <group ref={cups}>
          <ShapesMesh shapes={model.cups} materialId={entity.materialId} />
        </group>
        <group ref={vane}>
          <ShapesMesh shapes={model.vane} materialId={entity.materialId} />
        </group>
      </group>
    </FollowPiece>
  );
}

export function AnemometerView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const meters = useMemo(
    () =>
      Object.values(entities).flatMap((entity) => {
        const model = getPart(entity.type).apparatus?.(entity.params);
        return model?.kind === 'anemometer' ? [{ entity, model }] : [];
      }),
    [entities],
  );
  return meters.map(({ entity, model }) => (
    <Head key={entity.id} entity={entity} model={model} runtime={runtime} />
  ));
}
