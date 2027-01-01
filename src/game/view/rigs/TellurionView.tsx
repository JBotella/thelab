import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Group, Mesh } from 'three';
import { MOON_SCREEN, TELLURION } from '@/game/level/exhibits';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { MoonFace, Sunlit } from './sunlit';

const { earth: EARTH, moon: MOON } = TELLURION;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** El Sol, la Tierra y la Luna con sus brazos, y la Luna como se ve desde la Tierra. */
export function TellurionView({ runtime }: { runtime: GameRuntime }) {
  const [blue, grey, face] = useMemo(
    () => [new Sunlit('#3f86d8'), new Sunlit('#cfccc4'), new MoonFace()] as const,
    [],
  );
  useEffect(
    () => () => {
      for (const one of [blue, grey, face]) one.dispose();
    },
    [blue, grey, face],
  );
  const arm = useRef<Group>(null);
  const earth = useRef<Group>(null);
  const moon = useRef<Mesh>(null);
  const axis = useRef<Group>(null);

  useFrame(() => {
    const rig = runtime.rigs.tellurion;
    if (!rig.watches(runtime.eye)) return;
    const state = rig.state;
    const at = radians(state.earth);
    const [x, z] = [EARTH * Math.cos(at), -EARTH * Math.sin(at)];
    if (arm.current) arm.current.rotation.y = at;
    earth.current?.position.set(x, 0, z);
    // El eje apunta siempre al mismo sitio, y la Tierra gira con los días.
    if (axis.current) axis.current.rotation.y = rig.day * 2 * Math.PI;
    const way = radians(state.moon);
    const up = radians(state.height);
    const [mx, my, mz] = [
      MOON * Math.cos(up) * Math.cos(way),
      MOON * Math.sin(up),
      -MOON * Math.cos(up) * Math.sin(way),
    ];
    moon.current?.position.set(mx, my, mz);
    blue.face(-x, 0, -z);
    grey.face(-x - mx, -my, -z - mz);
    face.show(state.phase, state.eclipse);
  });

  return (
    <>
      <group position={[TELLURION.x, TELLURION.y, TELLURION.z]}>
        <mesh>
          <sphereGeometry args={[0.13, 32, 20]} />
          <meshBasicMaterial color="#ffd45e" toneMapped={false} />
        </mesh>
        <group ref={arm}>
          <mesh position={[EARTH / 2, -0.19, 0]} castShadow>
            <boxGeometry args={[EARTH, 0.016, 0.03]} />
            <meshStandardMaterial color="#c9a24a" roughness={0.3} metalness={0.9} />
          </mesh>
          <mesh position={[EARTH, -0.13, 0]}>
            <cylinderGeometry args={[0.006, 0.006, 0.13, 10]} />
            <meshStandardMaterial color="#c9a24a" roughness={0.3} metalness={0.9} />
          </mesh>
        </group>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
          <torusGeometry args={[EARTH, 0.002, 6, 96]} />
          <meshBasicMaterial color="#7fb6c2" />
        </mesh>
        <group ref={earth}>
          <group rotation={[0, 0, radians(23.44)]}>
            <group ref={axis}>
              <mesh material={blue}>
                <sphereGeometry args={[0.07, 28, 18]} />
              </mesh>
              <mesh>
                <cylinderGeometry args={[0.003, 0.003, 0.2, 8]} />
                <meshBasicMaterial color="#e76624" />
              </mesh>
            </group>
          </group>
          {/* El plano en el que da vueltas la Tierra: la Luna sube y baja de él. */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[MOON, 0.0012, 6, 64]} />
            <meshBasicMaterial color="#7fb6c2" />
          </mesh>
          <mesh ref={moon} material={grey}>
            <sphereGeometry args={[0.022, 20, 14]} />
          </mesh>
        </group>
      </group>
      <mesh position={[MOON_SCREEN.x, MOON_SCREEN.y, MOON_SCREEN.z]} material={face}>
        <planeGeometry args={[MOON_SCREEN.radius * 2.25, MOON_SCREEN.radius * 2.25]} />
      </mesh>
    </>
  );
}
