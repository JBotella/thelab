import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group, MeshBasicMaterial } from 'three';
import { boundsOf } from '@/core/geometry';
import { compose, IDENTITY } from '@/core/math';
import { isDrive } from '@/editor/mounting';
import { getEntityShapes, getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { useWorldStore } from '@/state/worldStore';
import { GHOST_MOUNTED } from './PlacementGhost';

/** Anillo en el eje de un motor: aquí se monta lo que gira. */
function Hint({ entity }: { entity: EntityRecord }) {
  const ref = useRef<Group>(null);
  const paint = useRef<MeshBasicMaterial>(null);
  const seat = getPart(entity.type).spindle!.seat!(entity.params);
  const { min, max } = boundsOf(getEntityShapes(entity));
  const radius = Math.max(0.07, Math.min(max[0] - min[0], max[2] - min[2]) * 0.28);
  const { position, rotation } = compose(entity.transform, {
    position: [0, seat + 0.02, 0],
    rotation: IDENTITY,
  });
  useFrame(({ clock }) => {
    const beat = (Math.sin(clock.elapsedTime * 5) + 1) / 2;
    ref.current?.scale.setScalar(1 + beat * 0.15);
    if (paint.current) paint.current.opacity = 0.55 + beat * 0.4;
  });
  return (
    <group ref={ref} position={[...position]} quaternion={[...rotation]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} renderOrder={2}>
        <torusGeometry args={[radius, radius * 0.09, 8, 40]} />
        {/* Se ve aunque el motor lo tape: es una señal, no una pieza. */}
        <meshBasicMaterial
          ref={paint}
          color={GHOST_MOUNTED}
          transparent
          depthTest={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

/** Mientras se coloca algo que gira, señala los ejes en los que se puede montar. */
export function SpindleHints({ placing }: { placing: readonly EntityRecord[] }) {
  const entities = useWorldStore((state) => state.world.entities);
  if (placing.length !== 1 || getPart(placing[0]!.type).mount !== 'hinge') return null;
  return Object.values(entities)
    .filter((entity) => isDrive(entity) && getPart(entity.type).spindle?.joint === 'hinge')
    .map((entity) => <Hint key={entity.id} entity={entity} />);
}
