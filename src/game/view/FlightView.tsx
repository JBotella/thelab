import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { DoubleSide, Quaternion, Vector3, type Group } from 'three';
import { subtract } from '@/core/math';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { setControl } from '@/state/editorActions';
import { isKey } from '@/state/keys';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { controlOf } from '@/systems/electricity/terminals';
import { FollowPiece } from './FollowPiece';
import { ShapesMesh } from './ShapesMesh';

/** rad/s a los que las palas ya se ven como un disco. */
const BLUR = 60;
const UP = new Vector3(0, 1, 0);

/** Las palas de una hélice, que giran, y el disco que dibujan cuando van deprisa. */
function Blades({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const { type, params, materialId } = entity;
  const { at, radius, shapes, axis } = useMemo(() => {
    const model = getPart(type).propeller!(params);
    const moving = getPart(type)
      .shapes(params)
      .filter(({ wheel }) => wheel)
      .map((placed) => ({ ...placed, position: subtract(placed.position, model.at) }));
    return { ...model, shapes: moving };
  }, [type, params]);
  const isUpright = axis !== undefined;
  const blades = useRef<Group>(null);
  const disc = useRef<Group>(null);
  useFrame(() => {
    if (!blades.current || !disc.current) return;
    // A derechas visto desde atrás.
    const angle = runtime.bladeAngleOf(entity.id);
    if (isUpright) blades.current.rotation.y = angle;
    else blades.current.rotation.z = -angle;
    disc.current.visible = (runtime.bladesOf(entity.id)?.spin ?? 0) > BLUR;
  });
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      <group position={at}>
        <group ref={blades}>
          <ShapesMesh shapes={shapes} materialId={materialId} />
        </group>
        <group ref={disc} visible={false} rotation={isUpright ? [Math.PI / 2, 0, 0] : [0, 0, 0]}>
          <mesh>
            <circleGeometry args={[radius, 48]} />
            <meshBasicMaterial
              color="#cfd8dc"
              transparent
              opacity={0.16}
              side={DoubleSide}
              depthWrite={false}
            />
          </mesh>
        </group>
      </group>
    </FollowPiece>
  );
}

/** Gajos de la campana, y m de cuerda por cada metro de radio. */
const GORES = 12;
const LINES = 1.7;
/** Parte de esfera que forma la campana. */
const CAP = Math.PI * 0.42;

/** La campana de un paracaídas y sus cuerdas. No choca con nada: solo se dibuja. */
function Canopy({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const { radius } = getPart(entity.type).parachute!(entity.params);
  const root = useRef<Group>(null);
  const toward = useMemo(() => new Vector3(0, 1, 0), []);
  const wanted = useMemo(() => new Quaternion(), []);
  // Con el borde en la altura 0 y radio 1.
  const globe = 1 / Math.sin(CAP);
  const rim = Math.cos(CAP) * globe;

  useFrame((_, delta) => {
    const group = root.current;
    if (!group) return;
    const reading = runtime.parachuteOf(entity.id);
    const inflation = reading?.inflation ?? 0;
    group.visible = inflation > 0.02;
    if (!group.visible) return;
    const { position } = runtime.poseOf(entity.id) ?? entity.transform;
    group.position.set(...position);
    wanted.setFromUnitVectors(UP, toward.set(...reading!.toward));
    group.quaternion.slerp(wanted, Math.min(1, delta * 6));
    // Primero sale estirado, y después se llena.
    const width = radius * (0.12 + 0.88 * inflation);
    group.scale.set(width, radius * Math.min(1, 0.3 + inflation), width);
  });

  const lines = useMemo(
    () =>
      new Float32Array(
        Array.from({ length: GORES }, (_, i) => {
          const angle = (i / GORES) * Math.PI * 2;
          return [0, 0, 0, Math.cos(angle), LINES, Math.sin(angle)];
        }).flat(),
      ),
    [],
  );
  return (
    <group ref={root} visible={false}>
      <group position={[0, LINES - rim, 0]}>
        {Array.from({ length: GORES }, (_, i) => (
          <mesh key={i} castShadow>
            <sphereGeometry
              args={[
                globe,
                4,
                10,
                (i / GORES) * Math.PI * 2,
                (Math.PI * 2) / GORES,
                0.05,
                CAP - 0.05,
              ]}
            />
            <meshStandardMaterial
              color={i % 2 ? '#f4f1e6' : '#ff7a1a'}
              roughness={0.9}
              side={DoubleSide}
            />
          </mesh>
        ))}
      </group>
      <lineSegments frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[lines, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color="#dfe5e6" />
      </lineSegments>
    </group>
  );
}

/** Hélices y paracaídas, y la tecla con la que los abre quien conduce. */
export function FlightView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const propellers = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).propeller),
    [entities],
  );
  const parachutes = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).parachute),
    [entities],
  );
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { stick } = useSessionStore.getState();
      if (event.repeat || !isKey(event, stick ? 'chute' : 'parachute')) return;
      if (!isExploring(useSessionStore.getState()) || runtime.driving === null) return;
      const packs = (runtime.carPiecesOf(runtime.driving) ?? []).filter(
        ({ type }) => getPart(type).parachute,
      );
      const { world } = useWorldStore.getState();
      // Todos a la vez: si queda alguno cerrado, se abren.
      const open = packs.some((pack) => controlOf(world, pack) === 0);
      for (const { id } of packs) setControl(id, open ? 1 : 0);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [runtime]);
  return (
    <>
      {propellers.map((entity) => (
        <Blades key={entity.id} entity={entity} runtime={runtime} />
      ))}
      {parachutes.map((entity) => (
        <Canopy key={entity.id} entity={entity} runtime={runtime} />
      ))}
    </>
  );
}
