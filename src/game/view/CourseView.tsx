import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Vector3, type Group } from 'three';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from '@/state/sessionStore';

/** m de los ojos a los que se dibuja, y m/s por debajo de los que no dice nada. */
const AWAY = 6;
const SLOWEST = 5;

const way = new Vector3();

/** Volando con el ratón, un aro donde el avión va de verdad: se acerca poco a poco a donde se mira. */
export function CourseView({ runtime }: { runtime: GameRuntime }) {
  const ring = useRef<Group>(null);
  useFrame(({ camera }) => {
    const { current } = ring;
    if (!current) return;
    const id = useSessionStore.getState().gas === null ? null : runtime.driving;
    const velocity = id === null ? undefined : runtime.vehicleOf(id)?.flight?.velocity;
    way.set(...(velocity ?? [0, 0, 0]));
    current.visible = way.length() > SLOWEST;
    if (!current.visible) return;
    current.position.copy(camera.position).addScaledVector(way.normalize(), AWAY);
    current.quaternion.copy(camera.quaternion);
  });
  return (
    <group ref={ring} visible={false} renderOrder={20}>
      <mesh renderOrder={20}>
        <ringGeometry args={[0.1, 0.122, 32]} />
        <meshBasicMaterial
          color="#ff7a1a"
          depthTest={false}
          transparent
          toneMapped={false}
          fog={false}
        />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.17, 0, 0]} renderOrder={20}>
          <planeGeometry args={[0.09, 0.02]} />
          <meshBasicMaterial
            color="#ff7a1a"
            depthTest={false}
            transparent
            toneMapped={false}
            fog={false}
          />
        </mesh>
      ))}
    </group>
  );
}
