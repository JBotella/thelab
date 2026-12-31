import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Color, Quaternion, Vector3, type Group } from 'three';
import { effects } from '@/engine/rendering/effects';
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
const [FIRE, CORE, BLUE, WARM, SMOKE] = ['#ff7a1a', '#ffb867', '#3f63ff', '#ffa050', '#c9cccd'].map(
  (name) => new Color(name),
) as [Color, Color, Color, Color, Color];
const [mouth, way, shade] = [new Vector3(), new Vector3(), new Color()];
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
  const puffs = useRef<Puff[]>([]);
  const next = useRef(0);
  const wait = useRef(0);

  useFrame((_, delta) => {
    const fire = flame.current;
    if (!fire) return;
    const power = runtime.rocketOf(entity.id)?.power ?? 0;
    const paused = runtime.isPaused(entity.id);
    if (blades.current) blades.current.rotation.y = runtime.fanOf(entity.id);
    if (power > 0) {
      const strength = 0.35 + 0.65 * power;
      const jet = (length: number, wide: number, color: Color, opacity: number, worn: number) => {
        mouth.setFromMatrixPosition(fire.matrixWorld);
        way
          .set(0, -1, 0)
          .transformDirection(fire.matrixWorld)
          .multiplyScalar(length * strength);
        effects.jet(mouth, way, wide, { color, opacity, worn, seed: length });
      };
      if (fan) {
        jet(radius * 6, radius * 0.95, BLUE, 0.4, 0.4);
        jet(radius * 2.6, radius * 0.7, WARM, 0.6, 0.3);
      } else {
        jet(radius * 13, radius * 1.7, FIRE, 0.9, 1);
        jet(radius * 7, radius * 1.05, CORE, 1, 0.4);
        effects.puff(mouth, radius * 2.4, { color: FIRE, opacity: 0.45 * strength, glow: 1 });
      }
    }
    if (paused) return;

    const dt = Math.min(delta, 0.1);
    wait.current += dt;
    // Un motor a reacción no echa humo: quema limpio y con mucho aire.
    if (fan || power <= 0) wait.current = 0;
    // Todas las que tocan desde el fotograma anterior, cada una ya donde estaría.
    while (wait.current >= EVERY) {
      wait.current -= EVERY;
      const { position, rotation } = runtime.poseOf(entity.id) ?? entity.transform;
      turned.set(...rotation);
      const at = new Vector3(0, nozzle - radius * 5, 0).applyQuaternion(turned);
      const spread = () => (Math.random() - 0.5) * 1.2;
      const flow = new Vector3(spread(), -BLOW, spread()).applyQuaternion(turned);
      at.add(new Vector3(...position)).addScaledVector(flow, wait.current);
      puffs.current[next.current] = { at, flow, age: wait.current };
      next.current = (next.current + 1) % PUFFS;
    }
    puffs.current.forEach((puff, i) => {
      puff.age += dt;
      if (puff.age >= LIFE) return;
      const life = puff.age / LIFE;
      puff.at.addScaledVector(puff.flow, dt * (1 - life) ** 2);
      // Contra el suelo se extiende, no lo atraviesa.
      puff.at.y = Math.max(puff.at.y, 0.02);
      // Recién salido todavía lo ilumina la llama.
      const heat = Math.max(0, 1 - life * 12);
      effects.puff(puff.at, radius * (1.3 + life * 6.5), {
        color: shade.copy(SMOKE).lerp(FIRE, heat),
        opacity: 0.5 * (1 - life) ** 1.3,
        glow: heat * 0.5,
        worn: life * 0.9,
        seed: (i * 0.37) % 1,
      });
    });
  });

  return (
    <>
      <FollowPiece id={entity.id} runtime={runtime}>
        <group ref={flame} position={[0, nozzle, 0]} />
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
