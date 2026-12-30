import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group, Mesh, MeshStandardMaterial } from 'three';
import { CHIMNEY, FIREBOX, FLYWHEELS } from '@/entities/electricity/plants';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { SteamPlant } from '@/systems/apparatus';
import { FollowPiece } from './FollowPiece';

/** rad/s del volante de una central de agua con 1 bar: más deprisa no se vería girar. */
const SPIN = 14;
const SPOKES = [0, 1, 2] as const;
const PUFFS = [0, 1, 2, 3, 4] as const;
/** s que tarda en deshacerse cada bocanada. */
const RISE = 3;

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
  const smoke = useRef<Group>(null);
  const [x, y, z] = CHIMNEY.at;
  useFrame(({ clock }) => {
    const plant = runtime.apparatusOf(entity.id);
    const level = plant instanceof SteamPlant ? plant.fire : 0;
    const now = clock.elapsedTime;
    if (fire.current) {
      fire.current.visible = level > 0.01;
      fire.current.scale.y = (0.3 + 0.7 * level) * (0.88 + 0.12 * Math.sin(now * 17));
    }
    if (!smoke.current) return;
    smoke.current.visible = level > 0.01;
    smoke.current.children.forEach((puff, i) => {
      const age = (now / RISE + i / PUFFS.length) % 1;
      puff.position.y = age * 0.9;
      puff.scale.setScalar(CHIMNEY.radius * (0.7 + age * 2.2));
      const material = (puff as Mesh).material as MeshStandardMaterial;
      material.opacity = 0.4 * (1 - age) * Math.min(1, level * 2);
    });
  });
  return (
    <group scale={entity.params.height! / FLYWHEELS['electric.steam'].size}>
      <mesh ref={fire} position={[...FIREBOX.at]} visible={false}>
        <boxGeometry args={[FIREBOX.width, FIREBOX.height, 0.004]} />
        <meshBasicMaterial color="#ff9a2e" toneMapped={false} />
      </mesh>
      <group ref={smoke} position={[x, y, z]} visible={false}>
        {PUFFS.map((i) => (
          <mesh key={i}>
            <sphereGeometry args={[1, 12, 8]} />
            <meshStandardMaterial color="#e6e9ea" transparent opacity={0} depthWrite={false} />
          </mesh>
        ))}
      </group>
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
