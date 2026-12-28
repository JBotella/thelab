import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { followJump, followSprint, recordKey } from '@/state/recordStore';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { FollowPiece } from './FollowPiece';
import { HeadlightsView } from './HeadlightsView';

const SPOKES = [0, 1, 2, 3, 4];

/** Las ruedas de un coche: suben, giran con el volante y ruedan. */
function Wheels({ entity, runtime }: { entity: EntityRecord; runtime: GameRuntime }) {
  const { wheels } = getPart(entity.type).vehicle!(entity.params);
  const refs = useRef<(Group | null)[]>([]);

  useFrame(() => {
    const states = runtime.vehicleOf(entity.id)?.wheels;
    wheels.forEach(({ at }, i) => {
      const { lift, steer, roll } = states?.[i] ?? { lift: 0, steer: 0, roll: 0 };
      const group = refs.current[i];
      group?.position.set(at[0], at[1] + lift, at[2]);
      group?.rotation.set(-roll, steer, 0, 'YXZ');
    });
  });

  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      {wheels.map(({ radius, width }, i) => (
        <group key={i} ref={(group) => void (refs.current[i] = group)}>
          <group rotation={[0, 0, Math.PI / 2]}>
            <mesh castShadow receiveShadow>
              <cylinderGeometry args={[radius, radius, width, 28]} />
              <meshStandardMaterial color="#1d2224" roughness={0.9} />
            </mesh>
            <mesh>
              <cylinderGeometry args={[radius * 0.62, radius * 0.62, width * 1.02, 24]} />
              <meshStandardMaterial color="#aeb7bb" roughness={0.35} metalness={0.6} />
            </mesh>
            {/* Los radios dejan ver que rueda. */}
            {SPOKES.map((spoke) => (
              <mesh key={spoke} rotation={[0, (spoke / SPOKES.length) * Math.PI * 2, 0]}>
                <mesh position={[radius * 0.32, 0, 0]}>
                  <boxGeometry args={[radius * 0.5, width * 1.1, radius * 0.13]} />
                  <meshStandardMaterial color="#ff7a1a" roughness={0.5} />
                </mesh>
              </mesh>
            ))}
          </group>
        </group>
      ))}
    </FollowPiece>
  );
}

const INTERVAL = 0.1;

export function VehicleView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const cars = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).vehicle),
    [entities],
  );
  const wait = useRef(0);
  useFrame((_, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const id = runtime.driving;
    const car = id === null ? undefined : useWorldStore.getState().world.entities[id];
    const reading = car && runtime.vehicleOf(car.id);
    if (!car || !reading) {
      if (useSessionStore.getState().dash) useSessionStore.setState({ dash: null });
      return;
    }
    const tanks = runtime.motorsOf(car.id).flatMap((motor) => {
      const tank = runtime.fuelOf(motor);
      return tank ? [{ ...tank, choked: runtime.engineOf(motor.id)?.choked ?? false }] : [];
    });
    const { sprint, jump } = runtime;
    const key = recordKey(useWorldStore.getState().world.id, car.id);
    followSprint(key, sprint);
    followJump(key, jump, reading.flight !== null);
    useSessionStore.setState({
      dash: {
        ...reading,
        fuel: tanks.reduce((sum, { litres }) => sum + litres, 0),
        capacity: tanks.reduce((sum, { capacity }) => sum + capacity, 0),
        choked: tanks.some(({ choked }) => choked),
        sprint,
        jump,
      },
    });
  });
  return (
    <>
      {cars.map((entity) => (
        <Wheels key={entity.id} entity={entity} runtime={runtime} />
      ))}
      <HeadlightsView cars={cars} runtime={runtime} />
    </>
  );
}
