import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Color, Object3D, Quaternion, Vector3, type InstancedMesh, type PointLight } from 'three';
import { boundsOf } from '@/core/geometry';
import { add, compose, scale, type Vec3 } from '@/core/math';
import { sound } from '@/engine/audio/SoundEngine';
import { effects } from '@/engine/rendering/effects';
import { getEntityShapes } from '@/entities/registry';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { burningOf } from '@/game/runtime/Fire';
import { useWorldStore } from '@/state/worldStore';

const MARKS = 1200;
/** Llamas de cada pieza. */
const PER_PIECE = 16;
/** Bocanadas de humo y chispas de cada pieza. */
const SMOKE = 7;
const SPARKS = 6;
const [FIRE, SOOT, EMBER] = ['#ff6a12', '#3b3734', '#ff8a24'].map((name) => new Color(name)) as [
  Color,
  Color,
  Color,
];
/** m de separación con la cara, para que la marca no parpadee. */
const LIFT = 0.0012;
/** m a los que el fuego se oye a la mitad, y chasquidos por segundo. */
const HALF_DISTANCE = 4;
const CRACKLES = 9;
const holder = new Object3D();
const [base, reach, normal] = [new Vector3(), new Vector3(), new Vector3()];
const front = new Vector3(0, 0, 1);
const still = new Quaternion();

const scatter = (i: number, seed: number) =>
  Math.abs((Math.sin(i * 127.1 + seed * 311.7) * 43758.5453) % 1);

/** Las llamas de lo que arde y las marcas negras que deja un láser. */
export function BurnView({ runtime }: { runtime: GameRuntime }) {
  const marksRef = useRef<InstancedMesh>(null);
  const lightRef = useRef<PointLight>(null);
  const entities = useWorldStore((state) => state.world.entities);
  const flammable = useMemo(
    () => Object.values(entities).filter((entity) => burningOf(entity)),
    [entities],
  );

  useFrame(({ clock, camera }, delta) => {
    const [marks, light] = [marksRef.current, lightRef.current];
    if (!marks || !light) return;
    let marked = 0;
    let nearest: { at: Vec3; away: number } | null = null;
    const time = clock.elapsedTime;
    for (const entity of flammable) {
      const burn = runtime.burnOf(entity.id);
      if (!burn || runtime.isGone(entity.id)) continue;
      const pose = runtime.poseOf(entity.id) ?? entity.transform;
      for (const { at, normal: facing, radius } of burn.marks) {
        if (marked === MARKS) break;
        const placed = compose(pose, {
          position: add(at, scale(facing, LIFT)),
          rotation: [0, 0, 0, 1],
        });
        holder.position.set(...placed.position);
        normal.set(...facing).applyQuaternion(still.set(...pose.rotation));
        holder.quaternion.setFromUnitVectors(front, normal);
        holder.scale.setScalar(radius);
        holder.updateMatrix();
        marks.setMatrixAt(marked++, holder.matrix);
      }
      if (!burn.burning) continue;
      const { min, max } = boundsOf(getEntityShapes(entity), pose);
      const size = max.map((n, i) => n - min[i]!);
      // Empieza por un punto y se va extendiendo por toda la pieza.
      const spread = Math.min(1, 0.25 + burn.burnt * 3);
      const start = burn.marks.at(-1);
      const from = start
        ? compose(pose, { position: start.at, rotation: [0, 0, 0, 1] }).position
        : null;
      const tall = Math.min(0.7, 0.12 + Math.max(size[0]!, size[2]!) * 0.45) * (0.6 + spread * 0.4);
      const placeOf = (i: number) =>
        ([0, 1, 2] as const).map((axis) => {
          // Las llamas buscan lo alto: las de dentro de la pieza no se verían.
          const share = scatter(i, 3 + axis);
          const whole = min[axis] + size[axis]! * (axis === 1 ? 1 - share ** 2 * 0.8 : share);
          return from ? from[axis] + (whole - from[axis]) * spread : whole;
        }) as unknown as Vec3;
      for (let i = 0; i < PER_PIECE; i++) {
        const turns = time * (0.9 + scatter(i, 1) * 0.7) + scatter(i, 2);
        const age = turns % 1;
        const strength = Math.sin(age * Math.PI);
        const height = tall * (1 + strength * 0.7) * (0.6 + scatter(i, 7) * 0.7);
        base.set(...placeOf(i));
        base.y += age * tall * 0.15;
        reach.set(
          (scatter(i, 8) - 0.5) * height * 0.4,
          height,
          (scatter(i, 9) - 0.5) * height * 0.4,
        );
        const seed = scatter(i, 10) + Math.floor(turns) * 0.37;
        effects.flame(base, reach, height * 0.34, { color: FIRE, opacity: strength * 0.85, seed });
      }
      for (let i = 0; i < SMOKE; i++) {
        const age = (time * 0.28 * (0.8 + scatter(i, 11) * 0.4) + i / SMOKE) % 1;
        base.set(...placeOf(i + 40));
        base.x += (scatter(i, 12) - 0.5) * age * tall;
        base.y += tall * (0.8 + age * 3.2);
        base.z += (scatter(i, 13) - 0.5) * age * tall;
        const opacity = 0.65 * spread * Math.min(1, age * 5) * (1 - age);
        effects.puff(base, tall * (0.35 + age * 0.9), {
          color: SOOT,
          opacity,
          worn: age,
          seed: scatter(i, 14),
        });
      }
      for (let i = 0; i < SPARKS; i++) {
        const age = (time * (0.6 + scatter(i, 15) * 0.5) + scatter(i, 16)) % 1;
        base.set(...placeOf(i + 80));
        base.x += Math.sin(age * 9 + i * 2) * 0.12 * tall;
        base.y += age * tall * 3;
        reach.set(Math.cos(age * 9 + i * 2) * 0.01, 0.025, 0);
        effects.streak(base, reach, 0.0035, { color: EMBER, opacity: 1 - age });
      }
      const at = max.map((n, i) => (n + min[i]!) / 2) as unknown as Vec3;
      const away = camera.position.distanceTo(normal.set(...at));
      if (!nearest || away < nearest.away) nearest = { at, away };
    }
    for (const at of runtime.dummyFires()) {
      const away = camera.position.distanceTo(normal.set(...at));
      if (!nearest || away < nearest.away) nearest = { at, away };
    }
    for (const [mesh, count] of [[marks, marked]] as const) {
      mesh.count = count;
      mesh.visible = count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    light.intensity = nearest ? 5 + Math.sin(time * 19) + Math.sin(time * 31) * 0.7 : 0;
    if (!nearest) return;
    light.position.set(nearest.at[0], nearest.at[1] + 0.3, nearest.at[2]);
    if (Math.random() < CRACKLES * delta)
      sound.crackle(1 / (1 + (nearest.away / HALF_DISTANCE) ** 2));
  });

  return (
    <>
      <instancedMesh
        ref={marksRef}
        args={[undefined, undefined, MARKS]}
        visible={false}
        frustumCulled={false}
      >
        <circleGeometry args={[1, 12]} />
        <meshStandardMaterial
          color="#120d0a"
          roughness={1}
          polygonOffset
          polygonOffsetFactor={-2}
        />
      </instancedMesh>
      <pointLight ref={lightRef} color="#ff9a45" intensity={0} distance={7} decay={2} />
    </>
  );
}
