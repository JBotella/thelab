import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  Color,
  Matrix4,
  Quaternion,
  Vector3,
  type CylinderGeometry,
  type InstancedMesh,
  type MeshStandardMaterial,
} from 'three';
import { subtract, type Vec3 } from '@/core/math';
import type { ConnectionRecord } from '@/entities/connections';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { RopeShape } from '@/systems/mechanics/ropes';

/** Lo que más puede tener una cuerda dibujada: tramos y arcos de varias poleas. */
const MAX_PIECES = 160;
const FIBER = new Color('#c9b48a');
const STRAINED = new Color('#e8462a');
const UP = new Vector3(0, 1, 0);

/** Los puntos de la cuerda en orden, de un extremo al otro. */
function pathOf({ spans, arcs }: RopeShape): Vec3[] {
  const path: Vec3[] = [];
  spans.forEach(([from, to], k) => {
    if (k === 0) path.push(from);
    else if (arcs[k]!.length === 0) path.push(from);
    path.push(to);
    const arc = arcs[k + 1];
    if (arc && arc.length > 0 && k + 1 < spans.length) path.push(...arc);
  });
  return path;
}

/**
 * Cuerda tensa entre sus paradas: un cilindro por tramo. Se pone roja al acercarse a lo que
 * aguanta, y desaparece si se rompe.
 */
export function RopeView({ link, runtime }: { link: ConnectionRecord; runtime: GameRuntime }) {
  const meshRef = useRef<InstancedMesh<CylinderGeometry, MeshStandardMaterial>>(null);
  const radius = Math.max(link.params.diameter! / 2000, 0.002);
  const helpers = useMemo(
    () => ({
      matrix: new Matrix4(),
      turn: new Quaternion(),
      size: new Vector3(),
      at: new Vector3(),
    }),
    [],
  );

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const reading = runtime.ropeReading(link);
    if (reading?.broken) {
      mesh.count = 0;
      return;
    }
    const path = pathOf(runtime.ropeShape(link));
    const { matrix, turn, size, at } = helpers;
    let count = 0;
    for (let i = 1; i < path.length && count < MAX_PIECES; i++) {
      const [from, to] = [path[i - 1]!, path[i]!];
      const span = new Vector3(...subtract(to, from));
      const long = span.length();
      if (long < 1e-5) continue;
      turn.setFromUnitVectors(UP, span.divideScalar(long));
      at.set((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2);
      // Algo más largo, para que los tramos no dejen huecos en las esquinas.
      size.set(radius, long + radius, radius);
      mesh.setMatrixAt(count++, matrix.compose(at, turn, size));
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    const strain = reading ? Math.min(1, reading.tension / link.params.strength!) : 0;
    mesh.material.color.copy(FIBER).lerp(STRAINED, Math.max(0, (strain - 0.5) * 2));
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, MAX_PIECES]}
      castShadow
      frustumCulled={false}
    >
      <cylinderGeometry args={[1, 1, 1, 8]} />
      <meshStandardMaterial roughness={0.9} color={FIBER} />
    </instancedMesh>
  );
}
