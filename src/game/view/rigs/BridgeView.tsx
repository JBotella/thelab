import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Color, Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three';
import { sound } from '@/engine/audio/SoundEngine';
import { BRIDGE } from '@/game/level/bridge';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { PANELS } from '@/systems/structures/bridges';
import { heardAt } from '../heardAt';

/** Medias barras, a los dos lados del tablero, del puente que más tiene. */
const BARS = 31 * 2 * 2;
const PLANKS = 4;
const [matrix, place, turn, size] = [new Matrix4(), new Vector3(), new Quaternion(), new Vector3()];
const [UP, along, shade] = [new Vector3(0, 1, 0), new Vector3(), new Color()];
const PULLS = new Color('#e5342b');
const PUSHES = new Color('#2f7de0');
const HIDDEN = new Matrix4().makeScale(0, 0, 0);
type At = readonly [number, number];

/** El puente barra a barra, coloreado por lo que trabaja, con sus tablas y sus pesas. */
export function BridgeView({ runtime }: { runtime: GameRuntime }) {
  const bars = useRef<InstancedMesh>(null);
  const planks = useRef<InstancedMesh>(null);
  const weights = useRef<InstancedMesh>(null);
  const seen = useRef({ built: -1, load: -1, settled: 0, gone: 0 });

  useFrame(({ camera }, delta) => {
    const rig = runtime.rigs.bridge;
    const was = seen.current;
    // Parado no hay nada que volver a dibujar.
    was.settled = rig.hasFallen ? was.settled + delta : 0;
    if (was.built === rig.built && was.load === rig.load && (was.settled === 0 || was.settled > 8))
      return;
    if (rig.gone.size > was.gone && was.built === rig.built) {
      const heard = heardAt([BRIDGE.x, BRIDGE.y, BRIDGE.z], camera.position.toArray());
      const level = 1 / (1 + (heard.away / 9) ** 2);
      if (rig.stuff.name === 'madera') sound.impact('wood', level);
      else sound.knock('clonk', 1, 20, heard);
      sound.knock('thud', 0.9, 24, heard);
    }
    Object.assign(was, { built: rig.built, load: rig.load, gone: rig.gone.size });

    const mesh = bars.current;
    if (mesh) {
      let k = 0;
      const draw = (from: At, to: At, side: number, thick: number, strain: number) => {
        place.set(
          (from[0] + to[0]) / 2,
          (from[1] + to[1]) / 2,
          BRIDGE.z + (side * BRIDGE.wide) / 2,
        );
        along.set(to[0] - from[0], to[1] - from[1], 0);
        size.set(thick, along.length(), thick);
        turn.setFromUnitVectors(UP, along.normalize());
        mesh.setMatrixAt(k, matrix.compose(place, turn, size));
        shade
          .set(rig.stuff.color)
          .lerp(strain > 0 ? PULLS : PUSHES, Math.min(1, Math.abs(strain)) ** 0.8);
        mesh.setColorAt(k++, shade);
      };
      rig.bars.forEach((bar, i) => {
        const [from, to] = [rig.jointAt(bar.a), rig.jointAt(bar.b)];
        const thick = Math.max(0.035, bar.edge * 1.7);
        for (const side of [-1, 1]) {
          if (!rig.gone.has(i)) {
            draw(from, to, side, thick, rig.strains[i]!);
            continue;
          }
          // Partida: cada mitad cuelga de su nudo.
          const half = (end: At, other: At): At => [
            end[0] + (other[0] - end[0]) * 0.42,
            end[1] + (other[1] - end[1]) * 0.42 - 0.12,
          ];
          draw(from, half(from, to), side, thick, 1);
          draw(to, half(to, from), side, thick, 1);
        }
      });
      while (k < BARS) mesh.setMatrixAt(k++, HIDDEN);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    if (planks.current) {
      for (let i = 0; i < PANELS * PLANKS; i++) {
        const panel = Math.floor(i / PLANKS);
        const [a, b] = [rig.jointAt(panel), rig.jointAt(panel + 1)];
        const at = ((i % PLANKS) + 0.5) / PLANKS;
        place.set(a[0] + (b[0] - a[0]) * at, a[1] + (b[1] - a[1]) * at + 0.03, BRIDGE.z);
        turn.setFromAxisAngle(along.set(0, 0, 1), Math.atan2(b[1] - a[1], b[0] - a[0]));
        size.set(0.25, 0.04, BRIDGE.wide + 0.1);
        planks.current.setMatrixAt(i, matrix.compose(place, turn, size));
      }
      planks.current.instanceMatrix.needsUpdate = true;
    }
    if (weights.current) {
      for (let i = 1; i < PANELS; i++) {
        const [wide, high, deep] = rig.weightSize(i);
        const [x, y] = rig.jointAt(i);
        place.set(x, y - 0.15 - high / 2, BRIDGE.z);
        size.set(wide, high, deep);
        const isThere = high > 1e-4;
        weights.current.setMatrixAt(
          i - 1,
          isThere ? matrix.compose(place, turn.identity(), size) : HIDDEN,
        );
      }
      weights.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <instancedMesh
        ref={bars}
        args={[undefined, undefined, BARS]}
        frustumCulled={false}
        castShadow
      >
        <cylinderGeometry args={[0.5, 0.5, 1, 12]} />
        <meshStandardMaterial roughness={0.45} metalness={0.35} />
      </instancedMesh>
      <instancedMesh
        ref={planks}
        args={[undefined, undefined, PANELS * PLANKS]}
        frustumCulled={false}
        castShadow
        receiveShadow
      >
        <boxGeometry />
        <meshStandardMaterial color="#8d6b45" roughness={0.85} />
      </instancedMesh>
      <instancedMesh
        ref={weights}
        args={[undefined, undefined, PANELS - 1]}
        frustumCulled={false}
        castShadow
      >
        <boxGeometry />
        <meshStandardMaterial color="#39434a" roughness={0.5} metalness={0.6} />
      </instancedMesh>
    </>
  );
}
