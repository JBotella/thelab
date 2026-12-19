import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  Color,
  Matrix4,
  Vector3,
  type Group,
  type InstancedMesh,
  type Mesh,
  type MeshStandardMaterial,
  type PointLight,
  type BufferGeometry,
  type MeshBasicMaterial,
} from 'three';
import { add, lerp, scale } from '@/core/math';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { controlOf, terminalsOf, toWorld } from '@/systems/electricity/terminals';
import { mouthsOf } from '@/systems/network/lines';
import { FollowPiece } from './FollowPiece';
import { ShapesMesh } from './ShapesMesh';

interface PieceProps {
  entity: EntityRecord;
  runtime: GameRuntime;
}

const TERMINAL_COLORS = { '+': '#e0443a', '-': '#2b3034' } as const;
/** Luz de una bombilla incandescente. */
const WARM = '#ffc766';
/** Donde se conectan las tuberías. */
const MOUTH = '#3f9fe0';
const BRASS = '#d9b45b';
const GLASS = '#dfe7e8';
const BURNT = '#1b1715';

/** Todos los bornes y bocas del laboratorio, en una sola llamada de dibujo. */
function Terminals({
  entities,
  runtime,
}: {
  entities: readonly EntityRecord[];
  runtime: GameRuntime;
}) {
  const ref = useRef<InstancedMesh>(null);
  const drawn = useRef<unknown>(null);
  const terminals = useMemo(
    () =>
      entities.flatMap((entity) => [
        ...terminalsOf(entity).map((terminal) => {
          const sign = terminal.id.slice(-1) as keyof typeof TERMINAL_COLORS;
          return { entity, terminal, color: TERMINAL_COLORS[sign] ?? BRASS };
        }),
        ...mouthsOf(entity).map((terminal) => ({ entity, terminal, color: MOUTH })),
      ]),
    [entities],
  );
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh || (drawn.current === terminals && !runtime.hasActivePieces)) return;
    const colored = drawn.current === terminals;
    drawn.current = terminals;
    const matrix = new Matrix4();
    terminals.forEach(({ entity, color, terminal: { position, size } }, i) => {
      const pose = runtime.poseOf(entity.id) ?? entity.transform;
      mesh.setMatrixAt(
        i,
        matrix.makeScale(size, size, size).setPosition(...toWorld(pose, position)),
      );
      if (colored) return;
      mesh.setColorAt(i, new Color(color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (!colored && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh
      // El tamaño de la memoria se decide al crearla.
      key={terminals.length}
      ref={ref}
      args={[undefined, undefined, terminals.length]}
      frustumCulled={false}
    >
      <sphereGeometry args={[1, 16, 12]} />
      <meshStandardMaterial roughness={0.35} metalness={0.3} />
    </instancedMesh>
  );
}

/** Palanca o mando giratorio, en la posición que le ha dado el jugador. */
function Handle({ entity, runtime }: PieceProps) {
  const ref = useRef<Group>(null);
  const { control, handle } = getPart(entity.type);
  const { params } = entity;
  const spec = useMemo(() => handle!(params), [handle, params]);
  const value = useWorldStore((state) => controlOf(state.world, entity));
  const { min, max } = control!;
  const pressed = useSimulationStore((state) => state.pressed === entity.id);
  const turn = pressed ? 1 : (value - min) / (max - min);
  const angle = lerp(spec.from, spec.to, turn);
  const pivot = add(spec.pivot, scale(spec.axis, -(spec.sink ?? 0) * turn));
  useFrame(() => {
    ref.current?.quaternion.setFromAxisAngle(new Vector3(...spec.axis), angle);
  });
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <group ref={ref} position={pivot}>
        <ShapesMesh shapes={spec.shapes} materialId="lab-safety" />
      </group>
    </FollowPiece>
  );
}

function Lamp({ entity, runtime }: PieceProps) {
  const glassRef = useRef<Mesh<BufferGeometry, MeshStandardMaterial>>(null);
  const haloRef = useRef<Mesh<BufferGeometry, MeshBasicMaterial>>(null);
  const { position, radius, color } = getPart(entity.type).lamp!(entity.params);
  // Un LED ya tiene el cristal de su color, y más brillo lo volvería blanco.
  const glassColor = useMemo(
    () => (color ? new Color(color).multiplyScalar(0.45) : new Color(GLASS)),
    [color],
  );
  const glow = color ? 0.9 : 2.2;
  useFrame(() => {
    const [glass, halo] = [glassRef.current, haloRef.current];
    if (!glass || !halo) return;
    // El ojo no percibe la luz en proporción: a media potencia se ve bastante más de la mitad.
    const visible = Math.sqrt(runtime.brightnessOf(entity));
    glass.material.color.set(runtime.isBroken(entity.id) ? BURNT : glassColor);
    glass.material.emissiveIntensity = visible * glow;
    halo.visible = visible > 0.02;
    halo.material.opacity = visible * 0.16;
  });
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      {/* Apenas mayor que la ampolla de la pieza, para cubrirla sin parpadeos. */}
      <mesh ref={glassRef} position={position} scale={radius * 1.015}>
        <sphereGeometry args={[1, 32, 20]} />
        <meshStandardMaterial roughness={0.15} emissive={color ?? WARM} emissiveIntensity={0} />
      </mesh>
      <mesh ref={haloRef} position={position} scale={radius * 1.5} visible={false}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshBasicMaterial
          color={color ?? WARM}
          transparent
          blending={AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
    </FollowPiece>
  );
}

/** Luces reales que se reparten las bombillas más potentes: más costarían fluidez. */
const LIGHTS = [0, 1] as const;

function LampLights({ lamps, runtime }: { lamps: readonly EntityRecord[]; runtime: GameRuntime }) {
  const refs = useRef<(PointLight | null)[]>([]);
  useFrame(() => {
    const brightest = lamps
      .map((entity) => {
        const { radius, position, color = WARM } = getPart(entity.type).lamp!(entity.params);
        return { entity, position, color, strength: runtime.brightnessOf(entity) * radius * 60 };
      })
      .sort((a, b) => b.strength - a.strength);
    for (const i of LIGHTS) {
      const light = refs.current[i];
      const lamp = brightest[i];
      if (!light) continue;
      light.intensity = lamp?.strength ?? 0;
      const pose = lamp && runtime.poseOf(lamp.entity.id);
      if (!pose) continue;
      light.position.set(...toWorld(pose, lamp.position));
      light.color.set(lamp.color);
    }
  });
  return LIGHTS.map((i) => (
    <pointLight
      key={i}
      ref={(light) => void (refs.current[i] = light)}
      intensity={0}
      distance={7}
    />
  ));
}

/** Lo que tienen de especial las piezas eléctricas: bornes, mandos y bombillas. */
export function ElectricView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const { wired, handled, lamps } = useMemo(() => {
    const all = Object.values(entities);
    return {
      wired: all.filter(({ type }) => getPart(type).electrical ?? getPart(type).hydraulic),
      handled: all.filter(({ type }) => getPart(type).handle),
      lamps: all.filter(({ type }) => getPart(type).lamp),
    };
  }, [entities]);
  return (
    <>
      {wired.length > 0 && <Terminals entities={wired} runtime={runtime} />}
      {handled.map((entity) => (
        <Handle key={entity.id} entity={entity} runtime={runtime} />
      ))}
      {lamps.map((entity) => (
        <Lamp key={entity.id} entity={entity} runtime={runtime} />
      ))}
      <LampLights lamps={lamps} runtime={runtime} />
    </>
  );
}
