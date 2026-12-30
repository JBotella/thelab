import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  Object3D,
  Quaternion,
  Vector3,
  type Group,
  type InstancedMesh,
} from 'three';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { FollowPiece } from './FollowPiece';

const PUFFS = 70;
/** Segundos que tarda una bocanada en deshacerse, y los que pasan entre una y otra. */
const LIFE = 2.2;
const EVERY = LIFE / PUFFS;
/** m/s a los que se aleja el humo de la tobera. */
const BLOW = 5;
/** Cada una hace dos palas. */
const BLADES = [0, 1, 2, 3, 4, 5, 6] as const;
const holder = new Object3D();
const turned = new Quaternion();

interface Puff {
  readonly at: Vector3;
  readonly flow: Vector3;
  age: number;
}

/** La llama de un cohete, que va con él, y la estela, que se queda donde se echó. */
function Exhaust({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const { nozzle, radius, fan } = getPart(entity.type).rocket!(entity.params);
  const flame = useRef<Group>(null);
  const blades = useRef<Group>(null);
  const smoke = useRef<InstancedMesh>(null);
  const puffs = useRef<Puff[]>([]);
  const next = useRef(0);
  const wait = useRef(0);

  useFrame(({ clock }, delta) => {
    const [fire, trail] = [flame.current, smoke.current];
    if (!fire || !trail) return;
    const power = runtime.rocketOf(entity.id)?.power ?? 0;
    const paused = runtime.isPaused(entity.id);
    if (blades.current) blades.current.rotation.y = runtime.fanOf(entity.id);
    fire.visible = power > 0;
    const flicker =
      1 + Math.sin(clock.elapsedTime * 71) * 0.1 + Math.sin(clock.elapsedTime * 43) * 0.08;
    fire.scale.set(1, (0.35 + 0.65 * power) * flicker, 1);
    if (paused) return;

    const dt = Math.min(delta, 0.1);
    wait.current += dt;
    // Un motor a reacción no echa humo: quema limpio y con mucho aire.
    if (!fan && power > 0 && wait.current >= EVERY) {
      wait.current = 0;
      const { position, rotation } = runtime.poseOf(entity.id) ?? entity.transform;
      turned.set(...rotation);
      const at = new Vector3(0, nozzle - radius * 5, 0).applyQuaternion(turned);
      const spread = () => (Math.random() - 0.5) * 1.2;
      const flow = new Vector3(spread(), -BLOW, spread()).applyQuaternion(turned);
      puffs.current[next.current] = { at: at.add(new Vector3(...position)), flow, age: 0 };
      next.current = (next.current + 1) % PUFFS;
    }
    let alive = 0;
    for (const puff of puffs.current) {
      puff.age += dt;
      if (puff.age >= LIFE) continue;
      const life = puff.age / LIFE;
      puff.at.addScaledVector(puff.flow, dt * (1 - life) ** 2);
      // Contra el suelo se extiende, no lo atraviesa.
      puff.at.y = Math.max(puff.at.y, 0.02);
      holder.position.copy(puff.at);
      holder.scale.setScalar(radius * (1 + life * 5) * (1 - life ** 3));
      holder.updateMatrix();
      trail.setMatrixAt(alive++, holder.matrix);
    }
    trail.count = alive;
    trail.visible = alive > 0;
    trail.instanceMatrix.needsUpdate = true;
  });

  const cone = (width: number, length: number, color: string, opacity: number) => (
    <mesh position={[0, -length / 2, 0]} rotation={[Math.PI, 0, 0]}>
      <coneGeometry args={[width, length, 16, 1, true]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={opacity}
        blending={AdditiveBlending}
        depthWrite={false}
      />
    </mesh>
  );
  return (
    <>
      <FollowPiece id={entity.id} runtime={runtime}>
        <group ref={flame} position={[0, nozzle, 0]} visible={false}>
          {fan ? (
            <>
              {cone(radius * 0.8, radius * 5, '#5b7dff', 0.35)}
              {cone(radius * 0.55, radius * 2.2, '#ffb066', 0.6)}
            </>
          ) : (
            <>
              {cone(radius * 1.1, radius * 11, '#ff7a1a', 0.7)}
              {cone(radius * 0.7, radius * 6, '#ffe9a8', 0.95)}
            </>
          )}
        </group>
        {fan && (
          <group ref={blades} position={[0, fan.at, 0]}>
            {BLADES.map((i) => (
              <mesh key={i} rotation={[0, (i * Math.PI) / BLADES.length, 0]}>
                <boxGeometry args={[fan.radius * 1.98, fan.radius * 0.1, fan.radius * 0.14]} />
                <meshStandardMaterial color="#3a4247" metalness={0.7} roughness={0.35} />
              </mesh>
            ))}
          </group>
        )}
      </FollowPiece>
      <instancedMesh
        ref={smoke}
        args={[undefined, undefined, PUFFS]}
        frustumCulled={false}
        visible={false}
      >
        <sphereGeometry args={[1, 10, 8]} />
        <meshStandardMaterial color="#d9dcdd" transparent opacity={0.22} depthWrite={false} />
      </instancedMesh>
    </>
  );
}

export function RocketView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const rockets = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).rocket),
    [entities],
  );
  return rockets.map((entity) => <Exhaust key={entity.id} entity={entity} runtime={runtime} />);
}
