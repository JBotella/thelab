import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  Color,
  Vector3,
  type BufferGeometry,
  type Group,
  type Mesh,
  type MeshStandardMaterial,
} from 'three';
import { clamp, invert, rotate, subtract, type Transform, type Vec3 } from '@/core/math';
import { createCable, shapeCable, type CableEnd } from '@/engine/rendering/cableGeometry';
import type { ConnectionRecord } from '@/entities/connections';
import { cylinderParts, tankInterior } from '@/entities/fluids';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { toWorld } from '@/systems/electricity/terminals';
import { lineEnd, type LineEnd } from '@/systems/network/lines';
import { FollowPiece } from './FollowPiece';
import { useMaterialLibrary } from './MaterialLibraryContext';

const WATER = '#2f8fc4';
const PIPE = '#7d8b92';

interface PieceProps {
  entity: EntityRecord;
  runtime: GameRuntime;
}

/** Agua de un depósito. Algo más estrecha que su interior, para que no parpadee con la pared. */
function TankWater({ entity, runtime }: PieceProps) {
  const ref = useRef<Mesh>(null);
  const { radius, bottom, height } = tankInterior(entity.params);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const depth = runtime.levelOf(entity) * height;
    mesh.visible = depth > 1e-4;
    mesh.scale.set(radius * 0.985, Math.max(depth, 1e-4), radius * 0.985);
    mesh.position.y = bottom + depth / 2 + 0.001;
  });
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <mesh ref={ref} receiveShadow>
        <cylinderGeometry args={[1, 1, 1, 40]} />
        <meshStandardMaterial color={WATER} roughness={0.08} metalness={0.1} />
      </mesh>
    </FollowPiece>
  );
}

/** Chorro que cae de un caño: más grueso cuanta más agua lleva. */
function JetView({ entity, runtime }: PieceProps) {
  const ref = useRef<Mesh>(null);
  const { radius } = entity.params;
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const jet = runtime.jets.find(({ id }) => id === entity.id);
    mesh.visible = jet !== undefined;
    if (!jet) return;
    // Un tanque lleno recibe el chorro en la superficie, no en el fondo.
    const tank = jet.target && useWorldStore.getState().world.entities[jet.target];
    const inside = tank && getPart(tank.type).hydraulic ? tankInterior(tank.params) : null;
    const depth = tank && inside ? runtime.levelOf(tank) * inside.height : 0;
    const length = Math.max(jet.length - depth, 0.01);
    const speed = jet.flow / (Math.PI * (radius! * 0.8) ** 2);
    const width = radius! * 0.75 * clamp(Math.sqrt(speed / 2), 0.2, 1);
    mesh.position.set(jet.from[0], jet.from[1] - length / 2, jet.from[2]);
    mesh.scale.set(width, length, width);
  });
  return (
    <mesh ref={ref} visible={false}>
      <cylinderGeometry args={[1, 0.75, 1, 14, 1, true]} />
      <meshStandardMaterial
        color={WATER}
        roughness={0.1}
        transparent
        opacity={0.75}
        depthWrite={false}
      />
    </mesh>
  );
}

/** Vástago de un cilindro: sale hasta la pieza que lleva montada. */
function RodView({
  entity,
  runtime,
  load,
}: PieceProps & { load: { link: ConnectionRecord; piece: EntityRecord } | undefined }) {
  const rodRef = useRef<Mesh>(null);
  const headRef = useRef<Group>(null);
  const materials = useMaterialLibrary();
  const { half, rod } = cylinderParts(entity.params);
  const seat = getPart(entity.type).spindle!.seat!(entity.params);
  useFrame(() => {
    const [mesh, head] = [rodRef.current, headRef.current];
    const pose = runtime.poseOf(entity.id);
    if (!mesh || !head || !pose) return;
    const carried = load && runtime.poseOf(load.piece.id);
    const top: Vec3 = carried
      ? rotate(invert(pose.rotation), subtract(toWorld(carried, load.link.anchorA), pose.position))
      : [0, seat, 0];
    const height = Math.max(top[1], seat);
    const start = half * 0.5;
    mesh.position.y = (height + start) / 2;
    mesh.scale.set(rod, height - start, rod);
    head.position.y = height - 0.002;
  });
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <mesh ref={rodRef} material={materials.get('steel')} castShadow receiveShadow>
        <cylinderGeometry args={[1, 1, 1, 24]} />
      </mesh>
      <group ref={headRef}>
        <mesh
          position={[0, entity.params.radius! * -0.06, 0]}
          material={materials.get('steel')}
          castShadow
        >
          <cylinderGeometry args={[rod * 1.5, rod * 1.5, entity.params.radius! * 0.12, 24]} />
        </mesh>
      </group>
    </FollowPiece>
  );
}

interface PipeViewProps {
  link: ConnectionRecord;
  from: EntityRecord;
  to: EntityRecord;
  runtime: GameRuntime;
}

/** m/s a los que una tubería se ve del todo azul. */
const FAST = 1.5;

/** Sigue a sus dos piezas y se vuelve azul según lo deprisa que lleva el agua. */
export function PipeView({ link, from, to, runtime }: PipeViewProps) {
  const meshRef = useRef<Mesh<BufferGeometry, MeshStandardMaterial>>(null);
  const geometry = useMemo(() => createCable(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const drawn = useRef<readonly unknown[]>([]);
  const ends = useMemo(() => {
    const [start, end] = link.terminals ?? ['', ''];
    return [lineEnd(link, from, start), lineEnd(link, to, end)] as const;
  }, [link, from, to]);
  const colors = useMemo(() => ({ idle: new Color(PIPE), full: new Color(WATER) }), []);

  useFrame(() => {
    const mesh = meshRef.current;
    const [poseA, poseB] = [runtime.poseOf(from.id), runtime.poseOf(to.id)];
    const [a, b] = ends;
    if (!mesh || !poseA || !poseB || !a || !b) return;
    const radius = Math.min(link.params.diameter! / 2000, a.size, b.size);
    const speed = Math.abs(runtime.pipeFlow(link)) / (Math.PI * radius ** 2);
    mesh.material.color.lerpColors(colors.idle, colors.full, clamp(speed / FAST, 0, 1));
    const current = [poseA, poseB, ends, radius];
    if (current.every((value, i) => value === drawn.current[i])) return;
    drawn.current = current;
    const end = (pose: Transform, { point, direction }: LineEnd): CableEnd => ({
      point: new Vector3(...toWorld(pose, point)),
      direction: new Vector3(...rotate(pose.rotation, direction)),
    });
    shapeCable(geometry, end(poseA, a), end(poseB, b), radius);
  });

  return (
    <mesh ref={meshRef} geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial roughness={0.45} />
    </mesh>
  );
}

/** Lo que tienen de especial las piezas con agua. Las tuberías las dibuja ConnectionsView. */
export function FluidView({ runtime }: { runtime: GameRuntime }) {
  const { entities, connections } = useWorldStore((state) => state.world);
  const { tanks, spouts, cylinders } = useMemo(() => {
    const ofKind = (kind: string) =>
      Object.values(entities).filter(
        ({ type, params }) => getPart(type).hydraulic?.(params).model.kind === kind,
      );
    const links = Object.values(connections).filter(({ kind }) => kind === 'slider');
    return {
      tanks: ofKind('tank'),
      spouts: ofKind('spout'),
      cylinders: ofKind('cylinder').map((entity) => {
        const link = links.find(({ b }) => b === entity.id);
        const piece = link && entities[link.a];
        return { entity, load: piece && { link, piece } };
      }),
    };
  }, [entities, connections]);
  return (
    <>
      {tanks.map((entity) => (
        <TankWater key={entity.id} entity={entity} runtime={runtime} />
      ))}
      {spouts.map((entity) => (
        <JetView key={entity.id} entity={entity} runtime={runtime} />
      ))}
      {cylinders.map(({ entity, load }) => (
        <RodView key={entity.id} entity={entity} load={load} runtime={runtime} />
      ))}
    </>
  );
}
