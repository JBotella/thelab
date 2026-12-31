import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Color, Vector3, type Group, type Mesh } from 'three';
import { effects } from '@/engine/rendering/effects';
import { CHIMNEY, FIREBOX, FLYWHEELS } from '@/entities/electricity/plants';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { SteamPlant } from '@/systems/apparatus';
import { FollowPiece } from './FollowPiece';

/** rad/s del volante de una central de agua con 1 bar: más deprisa no se vería girar. */
const SPIN = 14;
const SPOKES = [0, 1, 2] as const;
const PUFFS = 9;
const [FIRE, SMOKE] = [new Color('#ff7a1e'), new Color('#d5d9da')];
const [place, reach] = [new Vector3(), new Vector3()];
/** s que tarda en deshacerse cada bocanada. */
const RISE = 3.4;

type PlantType = keyof typeof FLYWHEELS;
interface Props {
  entity: EntityRecord;
  runtime: GameRuntime;
}

/** Las marcas del volante: sin ellas no se vería que gira. */
function Flywheel({ entity, runtime }: Props) {
  const spokes = useRef<Group>(null);
  const { size, at, radius, wide } = FLYWHEELS[entity.type as PlantType];
  useFrame((_, dt) => {
    if (!spokes.current) return;
    const plant = runtime.apparatusOf(entity.id);
    if (plant instanceof SteamPlant) spokes.current.rotation.x = plant.angle;
    else if (runtime.isActive(entity.id)) {
      const water = runtime.fluidOf(entity.id);
      const pushes = water && water.flow > 1e-6 ? Math.max(0, water.pressure) / 1e5 : 0;
      spokes.current.rotation.x += SPIN * Math.min(2, Math.sqrt(pushes)) * Math.min(dt, 0.1);
    }
  });
  return (
    <group
      scale={entity.params.height! / size}
      position={at.map((n) => (n * entity.params.height!) / size) as [number, number, number]}
    >
      <group ref={spokes}>
        {SPOKES.map((i) => (
          <mesh key={i} rotation={[(i * Math.PI) / 3, 0, 0]}>
            <boxGeometry args={[wide + 0.008, radius * 1.86, 0.026]} />
            <meshStandardMaterial color={i === 0 ? '#ff7a1a' : '#f2f4f5'} roughness={0.5} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** El fuego del hogar y el humo de la chimenea. */
function Boiler({ entity, runtime }: Props) {
  const fire = useRef<Mesh>(null);
  const body = useRef<Group>(null);
  const scale = entity.params.height! / FLYWHEELS['electric.steam'].size;
  const [x, y, z] = CHIMNEY.at;
  useFrame(({ clock }) => {
    const plant = runtime.apparatusOf(entity.id);
    const level = plant instanceof SteamPlant ? plant.fire : 0;
    const now = clock.elapsedTime;
    if (fire.current) {
      fire.current.visible = level > 0.01;
      fire.current.scale.y = (0.3 + 0.7 * level) * (0.88 + 0.12 * Math.sin(now * 17));
    }
    if (!body.current || level <= 0.01) return;
    const { matrixWorld } = body.current;
    const { at, width, height } = FIREBOX;
    for (let i = 0; i < 4; i++) {
      place.set(at[0] + width * (i / 3 - 0.5) * 0.75, at[1] - height * 0.5, at[2] + 0.012);
      reach.set(0, scale * height * (0.7 + 0.7 * level), 0);
      const look = { color: FIRE, opacity: 0.9, seed: i * 0.27 };
      effects.flame(place.applyMatrix4(matrixWorld), reach, scale * width * 0.17, look);
    }
    for (let i = 0; i < PUFFS; i++) {
      const age = (now / RISE + i / PUFFS) % 1;
      const drift = Math.sin(i * 2.4 + now * 0.3) * 0.12 * age;
      place.set(x + drift + age * age * 0.18, y + age * 1.25, z + drift);
      effects.puff(place.applyMatrix4(matrixWorld), scale * CHIMNEY.radius * (0.9 + age * 3.6), {
        color: SMOKE,
        opacity: 0.6 * Math.min(1, age * 8) * (1 - age) * Math.min(1, level * 2),
        worn: age * 0.85,
        seed: (i * 0.37) % 1,
      });
    }
  });
  return (
    <group ref={body} scale={scale}>
      <mesh ref={fire} position={[...FIREBOX.at]} visible={false}>
        <boxGeometry args={[FIREBOX.width, FIREBOX.height, 0.004]} />
        <meshBasicMaterial color="#ff9a2e" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Lo que se mueve en las centrales eléctricas. */
export function PlantView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const plants = useMemo(
    () => Object.values(entities).filter(({ type }) => type in FLYWHEELS),
    [entities],
  );
  return plants.map((entity) => (
    <FollowPiece key={entity.id} id={entity.id} runtime={runtime}>
      <Flywheel entity={entity} runtime={runtime} />
      {entity.type === 'electric.steam' && <Boiler entity={entity} runtime={runtime} />}
    </FollowPiece>
  ));
}
