import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { DoubleSide, type Group, type MeshStandardMaterial } from 'three';
import { LIFT, LIFT_X, TOWER, watchesTower } from '@/game/level/dropTower';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { dropTower, keepFalls, readyTower, towerFeathers, useTower } from '@/state/tower';
import { useWorldStore } from '@/state/worldStore';

const { x: X, z: Z, radius: RADIUS, from: FROM, to: TO } = TOWER;
/** s entre lecturas del panel. */
const INTERVAL = 0.1;
/** s que se ve la carga arriba antes de soltarla. */
const SHOWS = 1;
/** m entre los aros del tubo. */
const RINGS = Array.from({ length: 9 }, (_, i) => FROM + 0.05 + (i * (TO - FROM - 0.1)) / 8);
const WIDE = LIFT.east - LIFT.west;
const DEEP = LIFT.half * 2;

/** Una pluma: el astil y las barbas, algo curvadas. */
const Feather = () => (
  <>
    <mesh scale={[0.055, 0.009, 0.24]} castShadow>
      <sphereGeometry args={[1, 20, 10]} />
      <meshStandardMaterial color="#f7f5ee" roughness={0.9} />
    </mesh>
    <mesh position={[0, 0.005, 0.06]} rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[0.005, 0.003, 0.56, 6]} />
      <meshStandardMaterial color="#c9bfa4" roughness={0.6} />
    </mesh>
  </>
);

/** La torre de caída: el cristal del tubo, la cabina del ascensor y las plumas. */
export function TowerView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const feathers = useMemo(() => towerFeathers(entities), [entities]);
  const vanes = useRef(new Map<string, Group>());
  const cabin = useRef<Group>(null);
  const lamp = useRef<MeshStandardMaterial>(null);
  const due = useRef(0);
  const wait = useRef(0);

  useFrame((_, delta) => {
    const { isNear, isDue } = useTower.getState();
    const { tower } = runtime;
    const near = watchesTower(runtime.eye);
    if (near !== isNear) useTower.setState({ isNear: near });
    if (near && !isNear) readyTower(runtime);
    due.current = isDue ? due.current + delta : 0;
    if (due.current > SHOWS) dropTower(runtime);
    keepFalls(tower);
    wait.current += delta;
    if (near && wait.current > INTERVAL) {
      wait.current = 0;
      const { air, time } = useTower.getState();
      if (air !== tower.air || time !== tower.time)
        useTower.setState({ air: tower.air, time: tower.time });
    }
    if (cabin.current) cabin.current.position.y = runtime.liftHeight;
    // Verde, con aire; ámbar, sacándolo; rojo, sin él.
    lamp.current?.emissive.set(
      tower.air < 0.001 ? '#ff3b30' : tower.air > 0.98 ? '#2fd27a' : '#ffb02e',
    );
    for (const { id } of feathers) {
      const vane = vanes.current.get(id);
      const pose = runtime.poseOf(id);
      if (!vane || !pose) continue;
      vane.position.set(...pose.position);
      vane.quaternion.set(...pose.rotation);
    }
  });

  return (
    <>
      <mesh position={[X, (FROM + TO) / 2, Z]} renderOrder={2}>
        <cylinderGeometry args={[RADIUS, RADIUS, TO - FROM, 48, 1, true]} />
        <meshStandardMaterial
          color="#cfe9f2"
          transparent
          opacity={0.16}
          roughness={0.05}
          metalness={0}
          side={DoubleSide}
          depthWrite={false}
        />
      </mesh>
      {RINGS.map((y) => (
        <mesh key={y} position={[X, y, Z]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[RADIUS + 0.02, 0.04, 8, 48]} />
          <meshStandardMaterial color="#8d979c" roughness={0.35} metalness={0.8} />
        </mesh>
      ))}
      <mesh position={[X + 2.4, 1.48, Z + 0.25]}>
        <sphereGeometry args={[0.09, 16, 12]} />
        <meshStandardMaterial ref={lamp} color="#222" emissive="#2fd27a" emissiveIntensity={1.6} />
      </mesh>
      <group ref={cabin} position={[LIFT_X, 0, Z]}>
        <mesh position={[0, -0.04, 0]}>
          <boxGeometry args={[WIDE - 0.14, 0.12, DEEP - 0.04]} />
          <meshStandardMaterial color="#6f7a80" roughness={0.5} metalness={0.5} />
        </mesh>
        <mesh position={[0, LIFT.height - 0.05, 0]}>
          <boxGeometry args={[WIDE - 0.14, 0.08, DEEP - 0.04]} />
          <meshStandardMaterial color="#e76624" roughness={0.5} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[0, 1, side * (LIFT.half - 0.05)]}>
            <boxGeometry args={[WIDE - 0.2, 0.06, 0.05]} />
            <meshStandardMaterial color="#e76624" roughness={0.5} />
          </mesh>
        ))}
      </group>
      {feathers.map(({ id }) => (
        <group
          key={id}
          ref={(group) => {
            if (group) vanes.current.set(id, group);
            else vanes.current.delete(id);
          }}
        >
          <Feather />
        </group>
      ))}
    </>
  );
}
