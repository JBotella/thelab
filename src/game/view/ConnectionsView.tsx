import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Mesh,
  type MeshStandardMaterial,
} from 'three';
import { compose, cross, IDENTITY, rotate, scale, subtract, type Vec3 } from '@/core/math';
import {
  BELT_MARK_SPACING,
  createBelt,
  createBeltTexture,
  createSpring,
} from '@/engine/rendering/linkGeometry';
import {
  connectionFrame,
  isLineKind,
  type ConnectionId,
  type ConnectionRecord,
} from '@/entities/connections';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useEditorStore } from '@/state/editorStore';
import { useSessionStore } from '@/state/sessionStore';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { isCable } from '@/systems/electricity/terminals';
import { offsetBetween, rotorOf } from '@/systems/mechanics/transmission';
import { CableView } from './CableView';
import { PipeView } from './FluidView';
import { RopeView } from './RopeView';
import { JAM_COLOR } from './jamColor';
import { useMaterialLibrary } from './MaterialLibraryContext';

const UP = new Vector3(0, 1, 0);
const at = (frame: { position: Vec3; rotation: typeof IDENTITY }, position: Vec3): Vec3 =>
  compose(frame, { position, rotation: IDENTITY }).position;

/** Muelle estirado entre sus dos puntos, estén donde estén. */
function SpringView({ link, runtime }: { link: ConnectionRecord; runtime: GameRuntime }) {
  const meshRef = useRef<Mesh>(null);
  const materials = useMaterialLibrary();
  const geometry = useMemo(() => createSpring(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(() => {
    const mesh = meshRef.current;
    const poseA = runtime.poseOf(link.a);
    const poseB = link.b === null ? null : runtime.poseOf(link.b);
    if (!mesh || !poseA) return;
    const from = at(poseA, link.anchorA);
    const to = poseB ? at(poseB, link.anchorB) : link.anchorB;
    const direction = new Vector3(...subtract(to, from));
    const length = Math.max(direction.length(), 0.01);
    mesh.position.set(...from);
    mesh.quaternion.setFromUnitVectors(UP, direction.divideScalar(length));
    mesh.scale.set(1, length, 1);
  });
  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      material={materials.get('steel')}
      castShadow
      receiveShadow
    />
  );
}

interface BeltViewProps {
  id: ConnectionId;
  pulleyA: EntityRecord;
  pulleyB: EntityRecord;
  runtime: GameRuntime;
}

function BeltView({ id, pulleyA, pulleyB, runtime }: BeltViewProps) {
  const meshRef = useRef<Mesh<BufferGeometry, MeshStandardMaterial>>(null);
  const texture = useMemo(() => createBeltTexture(), []);
  const jammed = useSimulationStore(({ jams }) =>
    jams.some((jam) => jam.kind === 'clash' && jam.belts.includes(id)),
  );
  const angle = useRef(0);
  const [a, b] = [rotorOf(pulleyA), rotorOf(pulleyB)];
  const radiusA = a?.kind === 'pulley' ? a.radius : 0;
  const radiusB = b?.kind === 'pulley' ? b.radius : 0;
  const width = Math.min(a?.height ?? 0, b?.height ?? 0) * 0.5;
  const { radial, axial } = offsetBetween(pulleyA, pulleyB);
  const distance = Math.hypot(...radial);
  const geometry = useMemo(
    () => createBelt(radiusA, radiusB, distance, width, axial),
    [radiusA, radiusB, distance, width, axial],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => texture.dispose(), [texture]);

  useFrame(() => {
    const mesh = meshRef.current;
    const [poseA, poseB] = [runtime.poseOf(pulleyA.id), runtime.poseOf(pulleyB.id)];
    if (!mesh || !poseA || !poseB) return;
    const y = rotate(poseA.rotation, [0, 1, 0]);
    const along = subtract(poseB.position, poseA.position);
    const side = cross(along, y);
    const z = scale(side, 1 / Math.max(Math.hypot(...side), 1e-6));
    const x = cross(y, z);
    mesh.position.set(...poseA.position);
    mesh.quaternion.setFromRotationMatrix(
      new Matrix4().makeBasis(new Vector3(...x), new Vector3(...y), new Vector3(...z)),
    );

    // La correa avanza lo que gira la polea. Se acumula la diferencia porque el ángulo da saltos.
    const marker = new Vector3(1, 0, 0)
      .applyQuaternion(new Quaternion(...poseA.rotation))
      .applyQuaternion(mesh.quaternion.clone().invert());
    const current = Math.atan2(-marker.z, marker.x);
    const step = current - angle.current;
    angle.current = current;
    const turned = step - Math.round(step / (2 * Math.PI)) * 2 * Math.PI;
    const offset = mesh.material.map?.offset;
    if (!offset) return;
    offset.x = (offset.x - (turned * radiusA) / BELT_MARK_SPACING) % 1;
  });

  if (distance <= Math.abs(radiusA - radiusB)) return null;
  return (
    <mesh ref={meshRef} geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial
        map={texture}
        roughness={0.85}
        emissive={jammed ? JAM_COLOR : '#000000'}
      />
    </mesh>
  );
}

const MARK = { depthTest: false, depthWrite: false, transparent: true, opacity: 0.9 } as const;

/** Punto de la unión y, si lo tiene, su eje. Se ve a través de las piezas. */
function ConnectionMark({ link, owner }: { link: ConnectionRecord; owner: EntityRecord }) {
  const { anchor, axis } = connectionFrame(link, owner);
  const directed = link.kind === 'hinge' || link.kind === 'slider';
  const rotation = new Quaternion().setFromUnitVectors(UP, new Vector3(...axis));
  return (
    <group position={anchor} quaternion={rotation}>
      <mesh renderOrder={10}>
        <sphereGeometry args={[0.03, 16, 12]} />
        <meshBasicMaterial color="#43d3e6" {...MARK} />
      </mesh>
      {directed && (
        <mesh renderOrder={10}>
          <cylinderGeometry args={[0.008, 0.008, 0.5, 8]} />
          <meshBasicMaterial color="#43d3e6" {...MARK} />
        </mesh>
      )}
    </group>
  );
}

/** Primer punto elegido con la herramienta Unir. */
function LinkStartMark() {
  const start = useEditorStore((state) => state.linkStart);
  const entities = useWorldStore((state) => state.world.entities);
  if (!start) return null;
  const owner = start.entity === null ? null : entities[start.entity];
  const position = owner ? at(owner.transform, start.point) : start.point;
  return (
    <mesh position={position} renderOrder={11}>
      <sphereGeometry args={[0.045, 16, 12]} />
      <meshBasicMaterial color="#ffd23f" {...MARK} />
    </mesh>
  );
}

/** Al construir se marcan las uniones de lo seleccionado, o todas con la herramienta Unir. */
function ConnectionMarks() {
  const { entities, connections } = useWorldStore((state) => state.world);
  const selection = useEditorStore((state) => state.selection);
  const linking = useEditorStore((state) => state.tool === 'link');
  // Un cable o una tubería ya se ven enteros, con sus dos extremos.
  const visible = Object.values(connections).filter(
    (link) =>
      !isLineKind(link.kind) &&
      (linking || selection.includes(link.a) || (link.b !== null && selection.includes(link.b))),
  );
  return (
    <>
      {visible.map((link) => {
        const owner = entities[link.a];
        return owner && <ConnectionMark key={link.id} link={link} owner={owner} />;
      })}
      <LinkStartMark />
    </>
  );
}

export function ConnectionsView({ runtime }: { runtime: GameRuntime }) {
  const { entities, connections } = useWorldStore((state) => state.world);
  const building = useSessionStore((state) => state.mode === 'build');
  const stopped = useSimulationStore((state) => state.phase === 'stopped');
  return (
    <>
      {Object.values(connections).map((link) => {
        if (link.kind === 'spring')
          return <SpringView key={link.id} link={link} runtime={runtime} />;
        if (link.kind === 'rope') return <RopeView key={link.id} link={link} runtime={runtime} />;
        const [from, to] = [entities[link.a], link.b ? entities[link.b] : undefined];
        if ((isCable(link) || link.kind === 'hose') && from && to) {
          return <CableView key={link.id} link={link} from={from} to={to} runtime={runtime} />;
        }
        if (link.kind === 'pipe' && from && to) {
          return <PipeView key={link.id} link={link} from={from} to={to} runtime={runtime} />;
        }
        const [pulleyA, pulleyB] = [from, to];
        if (link.kind !== 'belt' || !pulleyA || !pulleyB) return null;
        return (
          <BeltView
            key={link.id}
            id={link.id}
            pulleyA={pulleyA}
            pulleyB={pulleyB}
            runtime={runtime}
          />
        );
      })}
      {building && stopped && <ConnectionMarks />}
    </>
  );
}
