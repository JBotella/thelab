import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { DoubleSide, type Group } from 'three';
import { subtract } from '@/core/math';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { setControl } from '@/state/editorActions';
import { isKey } from '@/state/keys';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { controlOf } from '@/systems/electricity/terminals';
import { Canopy } from './Canopy';
import { FollowPiece } from './FollowPiece';
import { ShapesMesh } from './ShapesMesh';

/** rad/s a los que las palas ya se ven como un disco. */
const BLUR = 60;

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
        <Canopy
          key={entity.id}
          radius={getPart(entity.type).parachute!(entity.params).radius}
          read={() => {
            const reading = runtime.parachuteOf(entity.id);
            const { position } = runtime.poseOf(entity.id) ?? entity.transform;
            return reading && { ...reading, position };
          }}
        />
      ))}
    </>
  );
}
