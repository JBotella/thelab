import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  Color,
  Matrix4,
  Vector3,
  type Group,
  type InstancedMesh,
  type MeshStandardMaterial,
  type PointLight,
} from 'three';
import { clamp } from '@/core/math';
import { depthAt, profileHeight, radiusAt } from '@/core/shell';
import { interiorOf } from '@/entities/interior';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { FLAME_COLORS } from '@/systems/chemistry/elements';
import { effects } from '@/engine/rendering/effects';
import { FollowPiece } from './FollowPiece';

const BUBBLES = 36;
const PUFFS = 18;
const PIECES = 30;
/** mol de metal por litro con los que se ven todos los trozos. */
const FULL_METAL = 0.5;
const METAL_COLORS = [
  ['zincMetal', '#8e989d'],
  ['magnesiumMetal', '#d9dee1'],
  ['sodiumMetal', '#d8d0b4'],
  ['lithiumMetal', '#c3c6c4'],
  ['potassiumMetal', '#c9cbd6'],
  ['cesiumMetal', '#d9c27a'],
  ['copperMetal', '#b8642a'],
] as const;
/** Los que pesan menos que el agua: el cesio, casi el doble, se hunde. */
const FLOATING = new Set<string>(['sodiumMetal', 'lithiumMetal', 'potassiumMetal']);
/** mol/s de gas por litro, y parte del recipiente que hierve por segundo, con los que se ve todo. */
const FULL_GAS = 0.02;
const FULL_STEAM = 0.002;
/** W por litro de algo que se enfría de golpe, con los que se ve todo el vapor. */
const FULL_SIZZLE = 1500;

const [STEAM, FLARE] = [new Color('#eef3f5'), new Color()];
const [place, reach] = [new Vector3(), new Vector3()];

/** Reparto fijo y sin dibujo aparente, de 0 a 1. */
const scatter = (i: number, seed: number) => (Math.sin(i * 127.1 + seed * 311.7) * 43758.5453) % 1;
const spread = (i: number, seed: number) => Math.abs(scatter(i, seed));

/** Espuma en la superficie al soltar gas y vapor al hervir. */
function Fizz({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const foamRef = useRef<InstancedMesh>(null);
  const piecesRef = useRef<InstancedMesh>(null);
  const flareRef = useRef<Group>(null);
  const matrix = useMemo(() => new Matrix4(), []);
  const { bottom, profile } = useMemo(() => interiorOf(entity)!, [entity]);
  const mouth = profile.at(-1)![0];

  useFrame(({ clock }) => {
    const [foam, pieces] = [foamRef.current, piecesRef.current];
    const mixture = runtime.mixtureOf(entity);
    if (!foam || !pieces || !mixture) return;
    const depth = depthAt(profile, mixture.level);
    const radius = radiusAt(profile, depth);
    const surface = bottom + depth;
    const time = clock.elapsedTime;
    /** Coloca las primeras instancias, cada una en un punto distinto de su recorrido. */
    const fill = (
      mesh: InstancedMesh,
      amount: number,
      speed: number,
      shape: (age: number, i: number) => readonly [reach: number, y: number, size: number],
    ) => {
      const capacity = mesh.instanceMatrix.count;
      mesh.count = amount > 0.01 ? Math.ceil(clamp(amount, 0, 1) * capacity) : 0;
      mesh.visible = mesh.count > 0;
      for (let i = 0; i < mesh.count; i++) {
        const age = (time * speed * (0.7 + spread(i, 1) * 0.6) + spread(i, 2)) % 1;
        const [reach, y, size] = shape(age, i);
        const angle = spread(i, 3) * Math.PI * 2;
        matrix.makeScale(size, size, size);
        matrix.setPosition(Math.cos(angle) * reach, y, Math.sin(angle) * reach);
        mesh.setMatrixAt(i, matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    const flare = flareRef.current;
    if (flare) {
      flare.visible = mixture.flare !== null;
      if (mixture.flare) {
        // El trozo que arde corre por la superficie, con el color de su metal.
        const wander = radius * 0.5;
        flare.position.set(Math.cos(time * 5) * wander, surface, Math.sin(time * 7) * wander);
        flare.scale.setScalar(radius * (0.8 + Math.sin(time * 29) * 0.15));
        const { color } = FLAME_COLORS[mixture.flare]!;
        const lamp = flare.children[0] as PointLight;
        lamp.color.set(color);
        place.copy(flare.position).applyMatrix4(foam.matrixWorld);
        reach.set(0, radius * 1.7, 0);
        effects.flame(place, reach, radius * 0.5, { color: FLARE.set(color) });
      }
    }
    const gas = mixture.volume > 0 ? mixture.gas / mixture.volume / FULL_GAS : 0;
    fill(foam, gas, 1.6, (age, i) => {
      const size = radius * 0.16 * (0.5 + spread(i, 4)) * Math.sin(age * Math.PI);
      return [Math.sqrt(spread(i, 5)) * (radius * 0.97 - size), surface + size * 0.4, size];
    });
    const metal = mixture.volume > 0 ? mixture.metal / mixture.volume : 0;
    const [kind, color] = METAL_COLORS.reduce((a, b) =>
      mixture.contents[b[0]] > mixture.contents[a[0]] ? b : a,
    );
    (pieces.material as MeshStandardMaterial).color.set(color);
    // Pegados al vidrio, que es donde se ven. Casi todos los alcalinos flotan; los demás se quedan en el fondo.
    fill(pieces, metal / FULL_METAL, 0, (_, i) => {
      const size = profile[0]![0] * (0.07 + spread(i, 4) * 0.08);
      const floats = FLOATING.has(kind);
      const y = floats ? surface : bottom + size * (0.6 + spread(i, 6) * 1.4);
      return [(floats ? radius : profile[0]![0]) * 0.97 - size * 0.3, y, size];
    });
    // Algo muy caliente dentro hace hervir el agua que lo toca, aunque el resto siga fría.
    const sizzle = runtime.sizzleOf(entity.id) / mixture.capacity / FULL_SIZZLE;
    const vapour = clamp(mixture.steam / mixture.capacity / FULL_STEAM + sizzle, 0, 1);
    const height = profileHeight(profile);
    for (let i = 0; vapour > 0.01 && i < Math.ceil(vapour * PUFFS); i++) {
      const turns = time * 0.45 * (0.7 + spread(i, 1) * 0.6) + spread(i, 2);
      const age = turns % 1;
      const angle = spread(i, 3) * Math.PI * 2 + time * 0.2;
      // Se estrecha para salir por la boca, y fuera se abre y se deshace.
      const wide = spread(i, 5) * mouth * (0.3 + age * 0.9);
      const rise = surface + age * (height * 1.5 + mouth * 1.6);
      place.set(Math.cos(angle) * wide, rise, Math.sin(angle) * wide);
      effects.puff(place.applyMatrix4(foam.matrixWorld), mouth * (0.45 + age * 1.1), {
        color: STEAM,
        opacity: 0.42 * Math.sin(age * Math.PI) ** 0.8,
        worn: age * 0.9,
        seed: spread(i, 4) + Math.floor(turns) * 0.37,
      });
    }
  });

  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <group ref={flareRef} visible={false}>
        <pointLight intensity={2} distance={3} decay={2} position={[0, 0.6, 0]} />
      </group>
      <instancedMesh
        ref={foamRef}
        args={[undefined, undefined, BUBBLES]}
        visible={false}
        frustumCulled={false}
      >
        <sphereGeometry args={[1, 10, 8]} />
        <meshStandardMaterial color="#f4fafc" roughness={0.3} />
      </instancedMesh>
      <instancedMesh
        ref={piecesRef}
        args={[undefined, undefined, PIECES]}
        visible={false}
        frustumCulled={false}
      >
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial roughness={0.35} metalness={0.7} flatShading />
      </instancedMesh>
    </FollowPiece>
  );
}

/** Lo que añaden las reacciones a los recipientes. Su líquido lo dibuja FluidView. */
export function ChemistryView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const vessels = useMemo(
    () => Object.values(entities).filter((entity) => runtime.mixtureOf(entity)),
    [entities, runtime],
  );
  return vessels.map((entity) => <Fizz key={entity.id} entity={entity} runtime={runtime} />);
}
