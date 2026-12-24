import { useFrame } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import { Object3D } from 'three';
import { rulesOf } from '@/entities/simulation';
import type { EntityRecord } from '@/entities/types';
import { weatherOf } from '@/entities/weather';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { isKey } from '@/state/keys';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { headlightsOn } from '@/systems/vehicles/headlights';
import { FollowPiece } from './FollowPiece';

const COLOR = '#fff1d6';
/** m que alcanzan, y a los que apunta su centro. */
const REACH = 110;
const AIM = 40;

/** Los dos faros de cada coche, en el parachoques, y la luz del que los lleva encendidos. */
export function HeadlightsView({
  cars,
  runtime,
}: {
  cars: readonly EntityRecord[];
  runtime: GameRuntime;
}) {
  /** El último que se ha conducido: al bajar, se quedan como estén. */
  const [car, setCar] = useState<string | null>(null);
  const [isLit, setLit] = useState(false);
  const isOn = () => {
    const { headlights } = useSessionStore.getState();
    const weather = weatherOf(rulesOf(useWorldStore.getState().world.simulation));
    return headlightsOn(headlights, runtime.driving !== null, weather);
  };

  useFrame(() => {
    if (runtime.driving !== null && runtime.driving !== car) setCar(runtime.driving);
    const lit = isOn();
    if (lit !== isLit) setLit(lit);
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || !isKey(event, 'headlights')) return;
      if (!isExploring(useSessionStore.getState()) || runtime.driving === null) return;
      useSessionStore.setState({ headlights: !isOn() });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return cars.map((entity) => (
    <Lamps key={entity.id} entity={entity} runtime={runtime} lit={isLit && entity.id === car} />
  ));
}

function Lamps({
  entity,
  runtime,
  lit,
}: {
  entity: EntityRecord;
  runtime: GameRuntime;
  lit: boolean;
}) {
  const s = entity.params.size!;
  const [target] = useState(() => new Object3D());
  return (
    <FollowPiece id={entity.id} runtime={runtime}>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * s * 0.19, s * -0.075, s * -0.45]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[s * 0.03, s * 0.024, s * 0.04, 24]} />
            <meshStandardMaterial color="#22282b" roughness={0.5} metalness={0.4} />
          </mesh>
          <mesh position={[0, 0, s * -0.0205]} rotation={[0, Math.PI, 0]}>
            <circleGeometry args={[s * 0.026, 24]} />
            <meshStandardMaterial
              color="#e8eef0"
              roughness={0.1}
              emissive={COLOR}
              emissiveIntensity={lit ? 6 : 0}
            />
          </mesh>
        </group>
      ))}
      {/* Una sola luz para los dos: sus haces se juntan a pocos metros, y cuesta la mitad. */}
      {lit && (
        <>
          <primitive object={target} position={[0, s * -0.2, -AIM]} />
          <spotLight
            // Algo más alta que los faros: así roza menos el suelo y se ve más lejos.
            position={[0, s * 0.15, s * -0.5]}
            target={target}
            color={COLOR}
            intensity={45}
            // Un faro concentra su luz hacia lo lejos: pierde menos que una bombilla.
            decay={0.45}
            distance={REACH}
            angle={0.5}
            penumbra={0.7}
            castShadow
            shadow-mapSize={[1024, 1024]}
            shadow-bias={-0.0006}
            shadow-normalBias={0.03}
            shadow-camera-near={0.1}
          />
        </>
      )}
    </FollowPiece>
  );
}
