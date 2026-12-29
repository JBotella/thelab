import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Vector3, type Group, type Mesh } from 'three';
import { rotate } from '@/core/math';
import { createCable, threadCable } from '@/engine/rendering/cableGeometry';
import { HangingCable } from '@/engine/rendering/HangingCable';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { Clamp } from '@/systems/apparatus';
import { toWorld } from '@/systems/electricity/terminals';

/** Radio del cable que une la pinza con su pantalla. */
const LEAD = 0.004;
const AHEAD = new Vector3(0, 0, 1);
const along = new Vector3();

/** La pinza que abraza el cable, y el que la une a su pantalla. */
function Jaw({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const jaw = useRef<Group>(null);
  const lead = useRef<Mesh>(null);
  const geometry = useMemo(() => createCable(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const shape = useMemo(() => new HangingCable(LEAD), []);
  const half = entity.params.height! / 2;
  useFrame(() => {
    const clamp = runtime.apparatusOf(entity.id);
    const grip = clamp instanceof Clamp ? clamp.grip : null;
    const pose = runtime.poseOf(entity.id);
    if (!jaw.current || !lead.current) return;
    jaw.current.visible = lead.current.visible = grip !== null;
    if (!grip || !pose || runtime.stale) return;
    const { at, direction } = grip;
    jaw.current.position.set(...at);
    jaw.current.quaternion.setFromUnitVectors(AHEAD, along.set(...direction).normalize());
    const down = rotate(pose.rotation, [0, -1, 0]);
    const moved = shape.update(
      { point: toWorld(pose, [0, -half * 0.8, 0]), direction: rotate(pose.rotation, [0, 0, -1]) },
      { point: [at[0], at[1] - 0.045, at[2]], direction: down },
      (point, reach) => runtime.surfacesNear(point, reach),
    );
    if (moved) threadCable(geometry, shape.points, LEAD, false);
  });
  return (
    <>
      <group ref={jaw} visible={false}>
        <mesh castShadow>
          <torusGeometry args={[0.032, 0.011, 12, 28]} />
          <meshStandardMaterial color="#ff7a1a" roughness={0.45} />
        </mesh>
        <mesh position={[0, -0.045, 0]} castShadow>
          <boxGeometry args={[0.022, 0.03, 0.024]} />
          <meshStandardMaterial color="#22282b" roughness={0.6} />
        </mesh>
      </group>
      <mesh ref={lead} geometry={geometry} visible={false} castShadow>
        <meshStandardMaterial color="#22282b" roughness={0.6} />
      </mesh>
    </>
  );
}

export function ClampView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const clamps = useMemo(
    () =>
      Object.values(entities).filter(
        ({ type, params }) => getPart(type).apparatus?.(params).kind === 'clamp',
      ),
    [entities],
  );
  return clamps.map((entity) => <Jaw key={entity.id} entity={entity} runtime={runtime} />);
}
