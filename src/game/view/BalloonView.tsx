import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { SRGBColorSpace, type Group, type Mesh } from 'three';
import { interiorOf } from '@/entities/interior';
import { LIMP, NECK } from '@/entities/chemistry/balloon';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { FollowPiece } from './FollowPiece';

/** Un globo, tan hinchado como esté. `mouth`: radio de la boca en la que está puesto. */
function Rubber({
  entity,
  runtime,
  mouth,
}: {
  entity: EntityRecord;
  runtime: GameRuntime;
  mouth: number | null;
}) {
  const model = useMemo(() => getPart(entity.type).balloon!(entity.params), [entity]);
  const group = useRef<Group>(null);
  const ball = useRef<Mesh>(null);
  const neck = useRef<Mesh>(null);
  const full = model.radius;
  const long = full * NECK;
  useFrame(() => {
    if (!group.current || !ball.current || !neck.current) return;
    group.current.visible = !runtime.isGone(entity.id);
    const still = model.gas ? full : full * LIMP;
    const radius = runtime.balloonOf(entity.id)?.radius ?? still;
    const bottom = model.mouth + long;
    ball.current.position.y = bottom + radius;
    // Casi vacío, cae alargado.
    ball.current.scale.set(radius, radius, radius);
    // El cuello se une a la bola con su misma pendiente.
    const joint = radius * 0.12;
    neck.current.position.y = model.mouth + (long + joint) / 2;
    neck.current.scale.set(1, long + joint, 1);
  });
  const end = mouth ?? full * 0.07;
  const material = (
    <meshStandardMaterial
      ref={(paint) => void paint?.color.setRGB(...model.color, SRGBColorSpace)}
      roughness={0.28}
      transparent
      opacity={0.9}
    />
  );
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <group ref={group}>
        <mesh ref={ball} castShadow>
          <sphereGeometry args={[1, 32, 24]} />
          {material}
        </mesh>
        <mesh ref={neck} castShadow>
          <cylinderGeometry args={[full * 0.13, end, 1, 24, 1, mouth === null]} />
          {material}
        </mesh>
        <mesh position={[0, model.mouth, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[end, Math.max(end * 0.12, full * 0.012), 8, 24]} />
          {material}
        </mesh>
      </group>
    </FollowPiece>
  );
}

export function BalloonView({ runtime }: { runtime: GameRuntime }) {
  const { entities, connections } = useWorldStore((state) => state.world);
  const balloons = useMemo(
    () =>
      Object.values(entities)
        .filter(({ type }) => getPart(type).balloon)
        .map((entity) => {
          const link = Object.values(connections).find(
            ({ kind, a }) => kind === 'weld' && a === entity.id,
          );
          const holder = link?.b ? entities[link.b] : undefined;
          const interior = holder && getPart(holder.type).chemical ? interiorOf(holder) : null;
          // Algo por fuera del vidrio.
          return { entity, mouth: interior ? interior.profile.at(-1)![0] * 1.1 : null };
        }),
    [entities, connections],
  );
  return balloons.map(({ entity, mouth }) => (
    <Rubber
      key={`${entity.id}:${mouth}:${entity.params.color}`}
      entity={entity}
      runtime={runtime}
      mouth={mouth}
    />
  ));
}
