import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  Object3D,
  Quaternion,
  Vector3,
  type InstancedMesh,
  type PointLight,
} from 'three';
import { boundsOf } from '@/core/geometry';
import { add, compose, scale, type Vec3 } from '@/core/math';
import { sound } from '@/engine/audio/SoundEngine';
import { createFlame } from '@/engine/rendering/flameGeometry';
import { getEntityShapes } from '@/entities/registry';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { burningOf } from '@/game/runtime/Fire';
import { useWorldStore } from '@/state/worldStore';

const FLAMES = 240;
const MARKS = 1200;
/** Llamas de cada pieza. */
const PER_PIECE = 14;
/** m de separación con la cara, para que la marca no parpadee. */
const LIFT = 0.0012;
/** m a los que el fuego se oye a la mitad, y chasquidos por segundo. */
const HALF_DISTANCE = 4;
const CRACKLES = 9;
const holder = new Object3D();
const [up, normal] = [new Vector3(0, 1, 0), new Vector3()];
const front = new Vector3(0, 0, 1);
const still = new Quaternion();

const scatter = (i: number, seed: number) =>
  Math.abs((Math.sin(i * 127.1 + seed * 311.7) * 43758.5453) % 1);

/** Las llamas de lo que arde y las marcas negras que deja un láser. */
export function BurnView({ runtime }: { runtime: GameRuntime }) {
  const flamesRef = useRef<InstancedMesh>(null);
  const coresRef = useRef<InstancedMesh>(null);
  const marksRef = useRef<InstancedMesh>(null);
  const lightRef = useRef<PointLight>(null);
  const entities = useWorldStore((state) => state.world.entities);
  const flammable = useMemo(
    () => Object.values(entities).filter((entity) => burningOf(entity)),
    [entities],
  );

  useFrame(({ clock, camera }, delta) => {
    const [flames, cores, marks, light] = [
      flamesRef.current,
      coresRef.current,
      marksRef.current,
      lightRef.current,
    ];
    if (!flames || !cores || !marks || !light) return;
    let [lit, marked] = [0, 0];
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
      for (let i = 0; i < PER_PIECE && lit < FLAMES; i++) {
        const age = (time * (1.4 + scatter(i, 1)) + scatter(i, 2)) % 1;
        const place = ([0, 1, 2] as const).map((axis) => {
          const whole = min[axis] + size[axis]! * scatter(i, 3 + axis);
          return from ? from[axis] + (whole - from[axis]) * spread : whole;
        });
        const strength = Math.sin(age * Math.PI);
        const height = tall * strength * (0.6 + scatter(i, 7) * 0.6);
        holder.position.set(place[0]!, place[1]! + height * 0.4 + age * tall * 0.3, place[2]!);
        holder.quaternion.setFromAxisAngle(up, scatter(i, 8) * 6);
        holder.scale.set(height * 0.28, height, height * 0.28);
        holder.updateMatrix();
        flames.setMatrixAt(lit, holder.matrix);
        holder.scale.multiplyScalar(0.55);
        holder.updateMatrix();
        cores.setMatrixAt(lit++, holder.matrix);
      }
      const at = max.map((n, i) => (n + min[i]!) / 2) as unknown as Vec3;
      const away = camera.position.distanceTo(normal.set(...at));
      if (!nearest || away < nearest.away) nearest = { at, away };
    }
    for (const [mesh, count] of [
      [flames, lit],
      [cores, lit],
      [marks, marked],
    ] as const) {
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

  const geometry = useMemo(
    () => ({ outer: createFlame('#ff7a1c', '#d3200a'), core: createFlame('#ffe9a0', '#ff8a1e') }),
    [],
  );
  useEffect(
    () => () => {
      geometry.outer.dispose();
      geometry.core.dispose();
    },
    [geometry],
  );
  const fire = (opacity: number) => (
    <meshBasicMaterial
      vertexColors
      transparent
      opacity={opacity}
      blending={AdditiveBlending}
      depthWrite={false}
      toneMapped={false}
    />
  );
  return (
    <>
      <instancedMesh
        ref={flamesRef}
        args={[geometry.outer, undefined, FLAMES]}
        visible={false}
        frustumCulled={false}
      >
        {fire(0.75)}
      </instancedMesh>
      <instancedMesh
        ref={coresRef}
        args={[geometry.core, undefined, FLAMES]}
        visible={false}
        frustumCulled={false}
      >
        {fire(0.9)}
      </instancedMesh>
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
