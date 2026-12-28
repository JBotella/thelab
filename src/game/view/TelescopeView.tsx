import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { DoubleSide, type Group, Vector3 } from 'three';
import { TELESCOPE } from '@/game/level/telescope';
import { usePlanetarium } from '@/state/planetariumStore';
import { useTelescope } from '@/state/telescopeStore';
import { useRig } from '@/state/rigStore';
import { horizonAt, toRoom } from '@/systems/astronomy/ephemeris';
import { sizeOf, Tube } from './Tube';

/** Altura más baja a la que apunta, como el seno: por debajo daría con la horquilla. */
const LOWEST = 0.12;
/** Parte de lo que le falta para apuntar que se mueve en un segundo. */
const SPEED = 2.5;
const aim = new Vector3();
const now = new Vector3(0, 0.7, 0.7);

/** El tubo y la horquilla, que apuntan de verdad a lo que se ha elegido. */
export function TelescopeView() {
  const fork = useRef<Group>(null);
  const tube = useRef<Group>(null);
  useFrame((_, delta) => {
    if (!fork.current || !tube.current) return;
    const { days, place } = usePlanetarium.getState();
    const { target } = useTelescope.getState();
    const horizon = horizonAt(days, place.latitude, place.longitude);
    const [x, y, z] = toRoom(target.way(days, place), horizon);
    aim.set(x, Math.max(y, LOWEST), z).normalize();
    now.lerp(aim, Math.min(1, delta * SPEED)).normalize();
    fork.current.rotation.y = Math.atan2(now.x, now.z);
    tube.current.rotation.x = -Math.asin(now.y);
  });
  const { mine, rig } = useRig();
  const radius = mine ? sizeOf(rig).radius : 0.33;
  const { x, z, floor, pivot } = TELESCOPE;
  return (
    <group position={[x, floor, z]}>
      <group ref={fork}>
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            position={[side * (radius + 0.04 + Math.min(0.1, radius) / 2), 1.18, 0]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[Math.min(0.1, radius), 0.9, Math.max(radius * 1.1, 0.07)]} />
            <meshStandardMaterial color="#1f5f63" roughness={0.5} metalness={0.2} />
          </mesh>
        ))}
        <group ref={tube} position={[0, pivot, 0]}>
          {mine ? <Tube rig={rig} /> : <SimpleTube />}
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              rotation={[0, 0, Math.PI / 2]}
              position={[side * (radius + 0.04), 0, 0]}
            >
              <cylinderGeometry args={[radius * 0.3, radius * 0.3, 0.12, 24]} />
              <meshStandardMaterial color="#8d979c" roughness={0.3} metalness={0.9} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}

/** El de los aumentos: un reflector de medio metro. */
function SimpleTube() {
  return (
    <>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.35]} castShadow receiveShadow>
        <cylinderGeometry args={[0.33, 0.33, 1.7, 40, 1, true]} />
        <meshStandardMaterial color="#e7ebe8" roughness={0.35} side={DoubleSide} />
      </mesh>
      {[-0.48, 0.1, 1.18].map((at) => (
        <mesh key={at} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, at]} castShadow>
          <cylinderGeometry args={[0.345, 0.345, 0.05, 40, 1, true]} />
          <meshStandardMaterial color="#ff7a1a" roughness={0.5} side={DoubleSide} />
        </mesh>
      ))}
      {/* El espejo, al fondo del tubo. */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.45]}>
        <cylinderGeometry args={[0.31, 0.31, 0.06, 40]} />
        <meshStandardMaterial color="#dfe9f2" roughness={0.05} metalness={1} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.51]} castShadow>
        <cylinderGeometry args={[0.33, 0.33, 0.06, 40]} />
        <meshStandardMaterial color="#22282c" roughness={0.6} />
      </mesh>
      {/* El ocular, y el buscador pequeño de al lado. */}
      <mesh position={[0, 0.4, 0.92]} castShadow>
        <cylinderGeometry args={[0.045, 0.06, 0.18, 20]} />
        <meshStandardMaterial color="#22282c" roughness={0.5} />
      </mesh>
      <mesh position={[0.2, 0.36, 0.6]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.04, 0.03, 0.42, 20]} />
        <meshStandardMaterial color="#22282c" roughness={0.5} />
      </mesh>
    </>
  );
}
