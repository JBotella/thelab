import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  Color,
  SRGBColorSpace,
  Vector3,
  type BufferGeometry,
  type Group,
  type Mesh,
  type MeshStandardMaterial,
} from 'three';
import { clamp, invert, rotate, subtract, type Transform, type Vec3 } from '@/core/math';
import { depthAt, profileHeight, radiusAt } from '@/core/shell';
import { createCable, shapeCable, type CableEnd } from '@/engine/rendering/cableGeometry';
import { createLiquid, shapeLiquid } from '@/engine/rendering/liquidGeometry';
import type { ConnectionRecord } from '@/entities/connections';
import { cylinderParts } from '@/entities/fluids';
import { interiorOf } from '@/entities/interior';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { boilOf } from '@/systems/chemistry/boil';
import { colorOf } from '@/systems/chemistry/color';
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

/** Del color de la mezcla, si es un recipiente de química. */
function tint(
  { material }: Mesh<BufferGeometry, MeshStandardMaterial>,
  entity: EntityRecord,
  runtime: GameRuntime,
): void {
  const mixture = runtime.mixtureOf(entity);
  if (mixture) material.color.setRGB(...colorOf(mixture), SRGBColorSpace);
}

/** Algo más estrecho que el interior, para que no parpadee con la pared. */
const SNUG = 0.985;
/** Deja ver lo que se hunde, y se dibuja antes que el vidrio que lo rodea. */
const BEFORE_GLASS = -1;

/** Líquido de un depósito o un recipiente. */
function LiquidView({ entity, runtime }: PieceProps) {
  const ref = useRef<Mesh<BufferGeometry, MeshStandardMaterial>>(null);
  const { bottom, profile } = useMemo(() => interiorOf(entity)!, [entity]);
  const height = profileHeight(profile);
  const geometry = useMemo(() => createLiquid(profile), [profile]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const drawn = useRef<readonly [BufferGeometry, number, number] | null>(null);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const depth = depthAt(profile, runtime.levelOf(entity));
    mesh.visible = depth > height * 1e-4;
    if (!mesh.visible) return;
    tint(mesh, entity, runtime);
    const slope = runtime.slopeOf(entity.id);
    const [shaped, last, leaning] = drawn.current ?? [];
    const mixture = runtime.mixtureOf(entity);
    const rolling = mixture ? boilOf(mixture, runtime.sizzleOf(entity.id)).rolling : 0;
    if (rolling > 0.03) {
      drawn.current = null;
      const [t, wide] = [clock.elapsedTime, radiusAt(profile, depth)];
      const tall = wide * 0.035 * rolling;
      shapeLiquid(
        geometry,
        profile,
        depth,
        slope,
        (x, z) =>
          (Math.sin((x / wide) * 6 + t * 9) +
            Math.sin((z / wide) * 7 - t * 11.3) +
            Math.sin(((x + z) / wide) * 9 + t * 14.7)) *
          tall *
          0.5,
      );
      return;
    }
    const isSame = shaped === geometry && slope === leaning;
    if (isSame && Math.abs(depth - last!) < height * 1e-5) return;
    drawn.current = [geometry, depth, slope];
    shapeLiquid(geometry, profile, depth, slope);
  });
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <mesh
        ref={ref}
        geometry={geometry}
        position={[0, bottom + height * 0.002, 0]}
        scale={[SNUG, 1, SNUG]}
        renderOrder={BEFORE_GLASS}
        receiveShadow
      >
        <meshStandardMaterial
          color={WATER}
          roughness={0.08}
          metalness={0.1}
          transparent
          opacity={0.72}
        />
      </mesh>
    </FollowPiece>
  );
}

/** El agua de una piscina se dibuja después de la tapa de los barcos, que la deja fuera de ellos. */
const LID_ORDER = 1;

/** Líquido de un hueco rectangular. Es transparente: se ve lo que se hunde. */
function BoxLiquidView({ entity, runtime }: PieceProps) {
  const waterRef = useRef<Mesh>(null);
  const lidRef = useRef<Mesh>(null);
  const { bottom, profile, rect } = useMemo(() => interiorOf(entity)!, [entity]);
  const height = profileHeight(profile);
  const { width, depth } = rect!;
  useFrame(() => {
    const [water, lid] = [waterRef.current, lidRef.current];
    if (!water || !lid) return;
    const tall = runtime.levelOf(entity) * height;
    water.visible = tall > height * 1e-4;
    water.scale.y = Math.max(tall, 1e-6);
    water.position.y = bottom + tall / 2;
    lid.visible = runtime.liftOf(entity.id) !== null && !water.visible;
  });
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <mesh ref={waterRef} scale={[width * SNUG, 1, depth * SNUG]} receiveShadow>
        <boxGeometry />
        <meshStandardMaterial
          color={WATER}
          roughness={0.08}
          metalness={0.1}
          transparent
          opacity={0.55}
          depthWrite={false}
        />
      </mesh>
      {/* No se ve, pero tapa: dentro de un barco a flote no se dibuja el agua de fuera. */}
      <mesh
        ref={lidRef}
        visible={false}
        renderOrder={LID_ORDER}
        position={[0, bottom + height, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <planeGeometry args={[width, depth]} />
        <meshBasicMaterial colorWrite={false} />
      </mesh>
    </FollowPiece>
  );
}

/** Chorro que cae de una salida de radio `radius`: más grueso cuanto más líquido lleva. */
function JetView({ entity, runtime, radius }: PieceProps & { radius: number }) {
  const ref = useRef<Mesh<BufferGeometry, MeshStandardMaterial>>(null);
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const jet = runtime.jets.find(({ id }) => id === entity.id);
    mesh.visible = jet !== undefined;
    if (!jet) return;
    tint(mesh, entity, runtime);
    // Un recipiente con líquido recibe el chorro en la superficie, no en el fondo.
    const target = jet.target && useWorldStore.getState().world.entities[jet.target];
    const inside = target ? interiorOf(target) : null;
    const depth = target && inside ? depthAt(inside.profile, runtime.levelOf(target)) : 0;
    const length = Math.max(jet.length - depth, 0.01);
    const speed = jet.flow / (Math.PI * (radius * 0.8) ** 2);
    const width = radius * 0.75 * clamp(Math.sqrt(speed / 2), 0.2, 1);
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

/** Líquidos, chorros y vástagos. Las tuberías las dibuja ConnectionsView. */
export function FluidView({ runtime }: { runtime: GameRuntime }) {
  const { entities, connections } = useWorldStore((state) => state.world);
  const { vessels, outlets, cylinders } = useMemo(() => {
    const ofKind = (kind: string) =>
      Object.values(entities).filter(
        ({ type, params }) => getPart(type).hydraulic?.(params).model.kind === kind,
      );
    const links = Object.values(connections).filter(({ kind }) => kind === 'slider');
    return {
      vessels: Object.values(entities).filter(interiorOf),
      outlets: [
        ...ofKind('spout').map((entity) => ({ entity, radius: entity.params.radius! })),
        ...Object.values(entities).flatMap((entity) => {
          const model = getPart(entity.type).chemical?.(entity.params);
          if (model?.kind !== 'vessel') return [];
          // Sin llave, cae por el borde al inclinarlo.
          const mouth = model.interior.profile.at(-1)![0];
          return [{ entity, radius: model.outlet?.radius ?? mouth * 0.25 }];
        }),
      ],
      cylinders: ofKind('cylinder').map((entity) => {
        const link = links.find(({ b }) => b === entity.id);
        const piece = link && entities[link.a];
        return { entity, load: piece && { link, piece } };
      }),
    };
  }, [entities, connections]);
  return (
    <>
      {vessels.map((entity) => {
        const View = interiorOf(entity)!.rect ? BoxLiquidView : LiquidView;
        return <View key={entity.id} entity={entity} runtime={runtime} />;
      })}
      {outlets.map(({ entity, radius }) => (
        <JetView key={entity.id} entity={entity} radius={radius} runtime={runtime} />
      ))}
      {cylinders.map(({ entity, load }) => (
        <RodView key={entity.id} entity={entity} load={load} runtime={runtime} />
      ))}
    </>
  );
}
