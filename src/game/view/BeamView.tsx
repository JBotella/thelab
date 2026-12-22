import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Color, Object3D, Vector3, type InstancedMesh } from 'three';
import { distance, type Vec3 } from '@/core/math';
import type { LightPath } from '@/game/runtime/beams';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { colorOf } from '@/systems/optics/light';

const MAX_PIECES = 1500;
/** m: más juntos que esto, los colores de un rayo se ven blancos. */
const TOGETHER = 0.002;
const WHITE: Vec3 = [1, 1, 1];
const UP = new Vector3(0, 1, 0);
const holder = new Object3D();
const color = new Color();
const [from, to, along] = [new Vector3(), new Vector3(), new Vector3()];

interface Piece {
  readonly ends: readonly [Vec3, Vec3];
  readonly color: Vec3;
  readonly radius: number;
}

/** Los tramos que hay que dibujar: uno blanco donde van juntos todos los colores de un rayo. */
function* piecesOf(paths: readonly LightPath[]): Generator<Piece> {
  const rays = new Map<Vec3, LightPath[]>();
  for (const path of paths) {
    const start = path.points[0]!;
    rays.set(start, [...(rays.get(start) ?? []), path]);
  }
  for (const ray of rays.values()) {
    const longest = Math.max(...ray.map(({ points }) => points.length));
    for (let i = 1; i < longest; i++) {
      const [first] = ray;
      const close = (end: number) =>
        ray.every(({ points }) => {
          const [a, b] = [points[end], first!.points[end]];
          return a && b && distance(a, b) < TOGETHER;
        });
      const joined = ray.length > 1 && close(i - 1) && close(i);
      for (const { points, wavelength, radius } of joined ? [first!] : ray) {
        const [start, end] = [points[i - 1], points[i]];
        if (start && end)
          yield { ends: [start, end], color: joined ? WHITE : colorOf(wavelength), radius };
      }
    }
  }
}

export function BeamView({ runtime }: { runtime: GameRuntime }) {
  const ref = useRef<InstancedMesh>(null);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    let count = 0;
    for (const piece of piecesOf(runtime.lightPaths)) {
      if (count === MAX_PIECES) break;
      from.set(...piece.ends[0]);
      to.set(...piece.ends[1]);
      along.subVectors(to, from);
      const length = along.length();
      if (length === 0) continue;
      holder.position.addVectors(from, to).multiplyScalar(0.5);
      holder.quaternion.setFromUnitVectors(UP, along.divideScalar(length));
      holder.scale.set(piece.radius, length, piece.radius);
      holder.updateMatrix();
      mesh.setMatrixAt(count, holder.matrix);
      mesh.setColorAt(count, color.setRGB(...piece.color));
      count++;
    }
    mesh.count = count;
    mesh.visible = count > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, MAX_PIECES]} frustumCulled={false}>
      <cylinderGeometry args={[1, 1, 1, 6, 1, true]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}
