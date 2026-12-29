import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { FollowPiece } from './FollowPiece';
import { ShapesMesh } from './ShapesMesh';

/** La cabeza de un aerogenerador, que se vuelve hacia el viento, y sus palas. */
function Head({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const { type, params, materialId } = entity;
  const { hub, head, blades } = useMemo(() => getPart(type).turbine!(params), [type, params]);
  const yaw = useRef<Group>(null);
  const spin = useRef<Group>(null);
  useFrame(() => {
    const turbine = runtime.turbineOf(entity.id);
    if (yaw.current) yaw.current.rotation.y = turbine?.yaw ?? 0;
    // A derechas, visto desde donde viene el viento.
    if (spin.current) spin.current.rotation.z = -(turbine?.angle ?? 0);
  });
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <group ref={yaw} position={hub}>
        <ShapesMesh shapes={head} materialId={materialId} />
        <group ref={spin}>
          <ShapesMesh shapes={blades} materialId={materialId} />
        </group>
      </group>
    </FollowPiece>
  );
}

export function TurbineView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const turbines = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).turbine),
    [entities],
  );
  return turbines.map((entity) => <Head key={entity.id} entity={entity} runtime={runtime} />);
}
