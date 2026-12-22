import { useFrame } from '@react-three/fiber';
import { Fragment, useMemo, useRef } from 'react';
import { Object3D, type Group, type InstancedMesh, type MeshStandardMaterial } from 'three';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { EngineInside } from './EngineInside';
import { useWorldStore } from '@/state/worldStore';

const PUFFS = 10;
/** Segundos que tarda una bocanada en deshacerse, y m que sube. */
const LIFE = 1.4;
const RISE = 0.55;
/** m que tiembla el motor en marcha. */
const SHAKE = 0.0025;
const holder = new Object3D();

/** Lo que se mueve en un motor de gasolina: su eje, aunque no lleve nada, y el humo del escape. */
function RunningEngine({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const { exhaust, shaft } = getPart(entity.type).engineLook!(entity.params);
  const group = useRef<Group>(null);
  const spindle = useRef<Group>(null);
  const smoke = useRef<InstancedMesh>(null);
  const strength = useRef(0);
  const age = useRef(0);

  useFrame(({ clock }, delta) => {
    const [root, axis, puffs] = [group.current, spindle.current, smoke.current];
    if (!root || !axis || !puffs) return;
    const pose = runtime.poseOf(entity.id) ?? entity.transform;
    const engine = runtime.engineOf(entity.id);
    const running = engine?.running === true && !runtime.isPaused(entity.id);
    const dt = Math.min(delta, 0.1);
    strength.current += ((running ? 1 : 0) - strength.current) * Math.min(1, dt * 3);
    const tremble = strength.current * SHAKE;
    root.position.set(...pose.position);
    root.position.y += Math.sin(clock.elapsedTime * 71) * tremble;
    root.quaternion.set(...pose.rotation);
    // El mismo ángulo que el cigüeñal: son una pieza.
    axis.rotation.y = engine?.angle ?? 0;

    age.current += dt;
    puffs.visible = strength.current > 0.02;
    for (let i = 0; i < PUFFS; i++) {
      const life = (age.current / LIFE + i / PUFFS) % 1;
      const size = (0.12 + life * 0.5) * shaft.radius * 3 * strength.current;
      const drift = Math.sin(i * 2.4 + age.current) * 0.05 * life;
      holder.position.set(exhaust[0] + drift, exhaust[1] + life * RISE, exhaust[2] + drift);
      holder.scale.setScalar(size * (1 - life ** 3));
      holder.updateMatrix();
      puffs.setMatrixAt(i, holder.matrix);
    }
    puffs.instanceMatrix.needsUpdate = true;
    (puffs.material as MeshStandardMaterial).opacity = 0.28 * strength.current;
  });

  const length = shaft.top - shaft.bottom;
  return (
    <group ref={group}>
      <group ref={spindle} position={[0, (shaft.top + shaft.bottom) / 2, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[shaft.radius * 1.04, shaft.radius * 1.04, length, 24]} />
          <meshStandardMaterial color="#ff7a1a" roughness={0.4} metalness={0.2} />
        </mesh>
        {/* La chaveta: deja ver que gira. */}
        <mesh position={[shaft.radius, 0, 0]}>
          <boxGeometry args={[shaft.radius * 0.5, length * 0.9, shaft.radius * 0.45]} />
          <meshStandardMaterial color="#22282b" roughness={0.6} />
        </mesh>
      </group>
      <instancedMesh ref={smoke} args={[undefined, undefined, PUFFS]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshStandardMaterial color="#cfd3d4" transparent opacity={0} depthWrite={false} />
      </instancedMesh>
    </group>
  );
}

export function EngineView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const engines = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).engineLook),
    [entities],
  );
  return engines.map((entity) => (
    <Fragment key={entity.id}>
      <RunningEngine entity={entity} runtime={runtime} />
      {getPart(entity.type).strokes && <EngineInside entity={entity} runtime={runtime} />}
    </Fragment>
  ));
}
