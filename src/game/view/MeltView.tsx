import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  Color,
  Object3D,
  RepeatWrapping,
  Vector3,
  type Group,
  type InstancedMesh,
  type Mesh,
  type MeshStandardMaterial,
} from 'three';
import { boundsOf } from '@/core/geometry';
import type { PlacedShape } from '@/core/shapes';
import { buildGeometry } from '@/engine/rendering/geometry';
import { createNoise, effects } from '@/engine/rendering/effects';
import { glowAt } from '@/engine/rendering/glow';
import { getEntityShapes } from '@/entities/registry';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { getMaterial } from '@/materials/catalog';
import { thermalOf } from '@/materials/thermal';
import { useWorldStore } from '@/state/worldStore';
import { createPuddle } from './puddle';

/** Lingotes y charcos que se dibujan a la vez. */
const MOST = 32;
/** m de grosor de un charco de agua. */
const WATER_FILM = 0.002;
const slots = Array.from({ length: MOST }, (_, i) => i);
const own = new Color();
/** Gotas que caen a la vez, las de cada pieza, y s entre dos miradas a dónde caen. */
const DROPS = 60;
const PER_PIECE = 5;
const LOOKS = 0.5;
const GRAVITY = 9.81;
/** s que tarda en extenderse lo que acaba de perder su forma. */
const SPREADS = 0.9;
const holder = new Object3D();
const [place, haze, ember] = [new Vector3(), new Color('#8f8a86'), new Color()];
const scatter = (i: number, seed: number) =>
  Math.abs((Math.sin(i * 127.1 + seed * 311.7) * 43758.5453) % 1);

/** La costra que flota en un metal líquido: donde es más oscura, se está enfriando. */
const crust = (() => {
  const texture = createNoise(0.35);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
})();

const getHeight = ([first]: readonly PlacedShape[]) =>
  first!.shape.kind === 'cylinder' ? first!.shape.height : 0;
const getReach = (shapes: readonly PlacedShape[]) => {
  const { min, max } = boundsOf(shapes);
  return Math.max(max[0] - min[0], max[2] - min[2]) / 2;
};

/** El metal que ha perdido su forma, líquido o ya frío, y el agua del hielo derretido. */
export function MeltView({ runtime }: { runtime: GameRuntime }) {
  const metals = useRef<Group>(null);
  const waters = useRef<Group>(null);
  const stream = useRef<Mesh>(null);
  /** De qué formas es la malla que tiene ahora cada una. */
  const drawn = useRef(new WeakMap<Mesh, readonly PlacedShape[]>());
  /** Cuándo se ha extendido cada una, y con qué forma. */
  const born = useRef(new Map<string, { readonly shapes: readonly PlacedShape[]; at: number }>());
  const drops = useRef<InstancedMesh>(null);
  /** A qué altura cae lo que gotea de cada pieza, y cuándo se miró. */
  const floors = useRef(new Map<string, { y: number; at: number }>());
  const entities = useWorldStore((state) => state.world.entities);
  const meltable = useMemo(
    () => Object.values(entities).filter(({ materialId }) => thermalOf(materialId).fusion),
    [entities],
  );

  useFrame(({ clock }) => {
    const time = clock.elapsedTime;
    crust.offset.set(time * 0.006, Math.sin(time * 0.05) * 0.2);
    if (!metals.current || !waters.current) return;
    let used = 0;
    for (const id of born.current.keys()) if (!runtime.castings.has(id)) born.current.delete(id);
    for (const [id, { shapes, entity, spread }] of runtime.castings) {
      const mesh = metals.current.children[used] as Mesh | undefined;
      const pose = runtime.poseOf(id);
      if (!mesh || !pose) continue;
      used++;
      mesh.position.set(...pose.position);
      mesh.quaternion.set(...pose.rotation);
      if (drawn.current.get(mesh) !== shapes) {
        mesh.geometry.dispose();
        const { shape } = shapes[0]!;
        mesh.geometry =
          spread && shape.kind === 'cylinder'
            ? createPuddle(shape.radius, shape.height, scatter(id.charCodeAt(0), id.charCodeAt(1)))
            : buildGeometry(shapes);
        drawn.current.set(mesh, shapes);
      }
      if (born.current.get(id)?.shapes !== shapes) born.current.set(id, { shapes, at: time });
      // De un montón pasa a un charco, con el mismo metal: al ensancharse, baja.
      const age = (time - born.current.get(id)!.at) / SPREADS;
      const wide = spread && age < 1 ? 0.55 + 0.45 * (1 - (1 - age) ** 3) : 1;
      mesh.scale.set(wide, 1 / wide ** 2, wide);
      if (spread && age < 1) mesh.position.y += (getHeight(shapes) / 2) * (1 / wide ** 2 - 1);
      const { color, roughness, metalness } = getMaterial(entity.materialId).visual;
      const material = mesh.material as MeshStandardMaterial;
      const celsius = runtime.glowOf(id);
      const glow = glowAt(celsius);
      // Líquido brilla como un espejo; al enfriarse queda mate.
      material.roughness = 0.08 + (1 - (runtime.meltOf(entity)?.melted ?? 0)) * roughness;
      material.metalness = metalness;
      material.color
        .copy(own.set(color))
        .multiplyScalar(glow ? Math.max(0.1, 1 - glow.strength) : 1);
      material.emissive.setRGB(...(glow?.color ?? [0, 0, 0]));
      material.emissiveIntensity = (glow?.strength ?? 0) * 1.25;
      if (glow && glow.strength > 0.6) {
        // El aire que sube de algo tan caliente, y alguna pavesa.
        const reach = getReach(shapes);
        for (let i = 0; i < 3; i++) {
          const life = (time * 0.35 + i / 3) % 1;
          place.set(...pose.position);
          place.x += (scatter(i, 3) - 0.5) * reach;
          place.z += (scatter(i, 4) - 0.5) * reach;
          place.y += life * (0.12 + reach * 2);
          const opacity = 0.05 * Math.sin(life * Math.PI);
          effects.puff(place, reach * (0.5 + life), {
            color: haze,
            opacity,
            worn: life,
            seed: i / 3,
          });
        }
        // Dentro de un crisol no: se vería a través de su pared.
        if (spread) {
          ember.setRGB(...glow.color);
          place.set(...pose.position);
          effects.puff(place, reach * 1.3, {
            color: ember,
            opacity: 0.035 * glow.strength,
            glow: 1,
          });
        }
      }
    }
    metals.current.children.forEach((mesh, i) => (mesh.visible = i < used));

    const falling = runtime.metalStream;
    const jet = stream.current;
    if (jet) {
      jet.visible = falling !== null;
      const source = falling && runtime.castings.get(falling.id);
      if (falling && source) {
        const { from, to, id } = falling;
        const tall = Math.max(0.01, from[1] - to[1]);
        jet.position.set(from[0], to[1] + tall / 2, from[2]);
        jet.scale.set(1, tall, 1);
        const material = jet.material as MeshStandardMaterial;
        const glow = glowAt(runtime.glowOf(id));
        material.color.set(getMaterial(source.entity.materialId).visual.color);
        material.emissive.setRGB(...(glow?.color ?? [0, 0, 0]));
        material.emissiveIntensity = glow?.strength ?? 0;
      }
    }

    const falls = drops.current;
    if (falls) {
      let count = 0;
      for (const entity of meltable) {
        const { id, materialId } = entity;
        const melt = runtime.meltOf(entity);
        if (!melt || melt.cast || melt.melted >= 1 || runtime.isGone(id) || runtime.isBathed(id))
          continue;
        const pose = runtime.poseOf(id) ?? entity.transform;
        let floor = floors.current.get(id);
        if (!floor || time - floor.at > LOOKS) {
          floor = { y: runtime.groundBelow(id)?.[1] ?? 0, at: time };
          floors.current.set(id, floor);
        }
        const { min, max } = boundsOf(getEntityShapes(entity), pose);
        const gap = min[1] - floor.y;
        const wide = Math.min(max[0] - min[0], max[2] - min[2]);
        // Apoyada no gotea: lo suyo va al charco.
        if (gap < wide * 0.15) continue;
        const glow = glowAt(runtime.glowOf(id));
        own.set(
          thermalOf(materialId).starts === undefined
            ? getMaterial(materialId).visual.color
            : '#bfe0ec',
        );
        if (glow) own.lerp(ember.setRGB(...glow.color), Math.min(1, glow.strength));
        const flies = Math.sqrt((2 * gap) / GRAVITY);
        const size = Math.min(0.012, Math.max(0.0025, wide * 0.045));
        for (let i = 0; i < PER_PIECE && count < DROPS; i++) {
          // Primero cuelga y engorda, y luego se suelta.
          const hangs = 0.5 + scatter(i, 5);
          const turns = time / (hangs + flies) + scatter(i, 6);
          const [t, round] = [(turns % 1) * (hangs + flies), Math.floor(turns)];
          const loose = Math.max(0, t - hangs);
          const big = size * Math.min(1, t / hangs) * (0.7 + scatter(i, 7) * 0.5);
          holder.position.set(
            min[0] + (max[0] - min[0]) * (0.2 + 0.6 * scatter(i, round * 0.17)),
            min[1] - big * 0.6 - (GRAVITY * loose * loose) / 2,
            min[2] + (max[2] - min[2]) * (0.2 + 0.6 * scatter(i, round * 0.23)),
          );
          holder.scale.set(big, big * (1.3 + Math.min(1.2, loose * 4)), big);
          holder.updateMatrix();
          falls.setMatrixAt(count, holder.matrix);
          falls.setColorAt(count++, own);
          if (glow) effects.puff(holder.position, big * 3, { color: own, opacity: 0.7, glow: 1 });
        }
      }
      falls.count = count;
      falls.visible = count > 0;
      falls.instanceMatrix.needsUpdate = true;
      if (falls.instanceColor) falls.instanceColor.needsUpdate = true;
    }

    let wet = 0;
    for (const { spilt, at } of runtime.thawed) {
      const mesh = waters.current.children[wet];
      if (!mesh || spilt <= 0) continue;
      const radius = Math.sqrt(spilt / 1000 / Math.PI / WATER_FILM);
      // Cada uno algo más alto, para que dos que se tocan no parpadeen.
      mesh.position.set(at[0], at[1] + 0.001 + wet * 0.0002, at[2]);
      mesh.scale.setScalar(radius);
      wet++;
    }
    waters.current.children.forEach((mesh, i) => (mesh.visible = i < wet));
  });

  return (
    <>
      <group ref={metals}>
        {slots.map((i) => (
          <mesh key={i} visible={false} castShadow receiveShadow>
            <cylinderGeometry args={[1, 1, 1, 40]} />
            <meshStandardMaterial emissiveMap={crust} />
          </mesh>
        ))}
      </group>
      <instancedMesh
        ref={drops}
        args={[undefined, undefined, DROPS]}
        visible={false}
        frustumCulled={false}
      >
        <sphereGeometry args={[1, 12, 10]} />
        <meshStandardMaterial roughness={0.12} metalness={0.3} />
      </instancedMesh>
      <mesh ref={stream} visible={false}>
        <cylinderGeometry args={[0.004, 0.003, 1, 10]} />
        <meshStandardMaterial roughness={0.1} metalness={0.8} />
      </mesh>
      <group ref={waters}>
        {slots.map((i) => (
          <mesh key={i} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[1, 32]} />
            <meshStandardMaterial
              color="#9fc4d2"
              roughness={0.05}
              transparent
              opacity={0.45}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
    </>
  );
}
