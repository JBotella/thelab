import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Matrix4, type InstancedMesh, type MeshStandardMaterial } from 'three';
import { clamp } from '@/core/math';
import { depthAt, profileHeight, radiusAt } from '@/core/shell';
import { interiorOf } from '@/entities/interior';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { FollowPiece } from './FollowPiece';

const BUBBLES = 36;
const PUFFS = 10;
const PIECES = 30;
/** mol de metal por litro con los que se ven todos los trozos. */
const FULL_METAL = 0.5;
const METAL_COLORS = [
  ['zincMetal', '#8e989d'],
  ['magnesiumMetal', '#d9dee1'],
  ['sodiumMetal', '#d8d0b4'],
  ['copperMetal', '#b8642a'],
] as const;
/** mol/s de gas por litro, y parte del recipiente que hierve por segundo, con los que se ve todo. */
const FULL_GAS = 0.02;
const FULL_STEAM = 0.002;

/** Reparto fijo y sin dibujo aparente, de 0 a 1. */
const scatter = (i: number, seed: number) => (Math.sin(i * 127.1 + seed * 311.7) * 43758.5453) % 1;
const spread = (i: number, seed: number) => Math.abs(scatter(i, seed));

/** Espuma en la superficie al soltar gas y vapor al hervir. */
function Fizz({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const foamRef = useRef<InstancedMesh>(null);
  const steamRef = useRef<InstancedMesh>(null);
  const piecesRef = useRef<InstancedMesh>(null);
  const matrix = useMemo(() => new Matrix4(), []);
  const { bottom, profile } = useMemo(() => interiorOf(entity)!, [entity]);
  const mouth = profile.at(-1)![0];

  useFrame(({ clock }) => {
    const [foam, steam, pieces] = [foamRef.current, steamRef.current, piecesRef.current];
    const mixture = runtime.mixtureOf(entity);
    if (!foam || !steam || !pieces || !mixture) return;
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
    // Pegados al vidrio, que es donde se ven. El sodio flota; los demás se quedan en el fondo.
    fill(pieces, metal / FULL_METAL, 0, (_, i) => {
      const size = profile[0]![0] * (0.07 + spread(i, 4) * 0.08);
      const y = kind === 'sodiumMetal' ? surface : bottom + size * (0.6 + spread(i, 6) * 1.4);
      return [(kind === 'sodiumMetal' ? radius : profile[0]![0]) * 0.97 - size * 0.3, y, size];
    });
    fill(steam, mixture.steam / mixture.capacity / FULL_STEAM, 0.45, (age, i) => {
      // Se estrecha para salir por la boca.
      const size = mouth * (0.2 + age * 0.5) * Math.sin(age * Math.PI);
      const rise = surface + age * (profileHeight(profile) * 1.2 + mouth);
      return [spread(i, 5) * mouth * (0.3 + age * 0.5), rise, size];
    });
  });

  return (
    <FollowPiece id={entity.id} runtime={runtime}>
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
      <instancedMesh
        ref={steamRef}
        args={[undefined, undefined, PUFFS]}
        visible={false}
        frustumCulled={false}
      >
        <sphereGeometry args={[1, 12, 10]} />
        <meshStandardMaterial
          color="#ffffff"
          roughness={1}
          transparent
          opacity={0.16}
          depthWrite={false}
        />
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
