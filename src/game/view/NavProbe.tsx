import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Vector3 } from 'three';
import { rotate } from '@/core/math';
import { zoneAt } from '@/game/level/zones';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore, type Nav } from '@/state/sessionStore';
import { headingOf } from '@/systems/navigation';

const INTERVAL = 0.1;
const ahead = new Vector3();

/** Cuenta a la brújula y al mapa dónde se está y hacia dónde se va. */
export function NavProbe({ runtime }: { runtime: GameRuntime }) {
  const wait = useRef(0);
  useFrame(({ camera }, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const { nav: shown, mode } = useSessionStore.getState();
    if (mode !== 'explore') return;
    const ridden = runtime.piloting ?? runtime.driving;
    const pose = ridden === null ? null : runtime.poseOf(ridden);
    const [x, y, z] = pose?.position ?? runtime.eye;
    camera.getWorldDirection(ahead);
    const way = pose ? rotate(pose.rotation, [0, 0, -1]) : ahead.toArray();
    // Con el morro hacia arriba o hacia abajo del todo no hay rumbo: vale el último.
    const isFlat = Math.hypot(way[0], way[2]) > 0.15;
    const nav: Nav = {
      x: Math.round(x),
      z: Math.round(z),
      heading: isFlat || !shown ? Math.round(headingOf(way[0], way[2])) % 360 : shown.heading,
      height: Math.round(y),
      isOutdoors: zoneAt([x, y, z]) === 'yard',
      isRiding: pose !== null,
    };
    const keys = Object.keys(nav) as (keyof Nav)[];
    if (!shown || keys.some((key) => nav[key] !== shown[key])) useSessionStore.setState({ nav });
  });
  return null;
}
