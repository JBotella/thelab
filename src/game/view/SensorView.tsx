import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Quaternion, Vector3, type Mesh, type MeshBasicMaterial } from 'three';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';

const UP = new Vector3(0, 1, 0);
const CLEAR = '#ff4a3a';
const CUT = '#3dff7a';
/** Metros. */
const RADIUS = 0.004;

/** Rayo de un sensor: rojo si no encuentra nada y verde cuando algo lo corta. */
function BeamView({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const ref = useRef<Mesh>(null);
  const materialRef = useRef<MeshBasicMaterial>(null);
  useFrame(() => {
    const [mesh, material] = [ref.current, materialRef.current];
    const beam = runtime.beamOf(entity);
    if (!mesh || !material || !beam) return;
    const direction = new Vector3(...beam.direction);
    mesh.position.set(...beam.from).addScaledVector(direction, beam.length / 2);
    mesh.quaternion.copy(new Quaternion().setFromUnitVectors(UP, direction));
    mesh.scale.set(RADIUS, Math.max(beam.length, 1e-3), RADIUS);
    material.color.set(beam.cut ? CUT : CLEAR);
  });
  return (
    <mesh ref={ref}>
      <cylinderGeometry args={[1, 1, 1, 8, 1, true]} />
      <meshBasicMaterial ref={materialRef} transparent opacity={0.55} depthWrite={false} />
    </mesh>
  );
}

export function SensorView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const beams = useMemo(
    () =>
      Object.values(entities).filter(
        ({ type, params }) => getPart(type).sensor?.(params).kind === 'beam',
      ),
    [entities],
  );
  return beams.map((entity) => <BeamView key={entity.id} entity={entity} runtime={runtime} />);
}
