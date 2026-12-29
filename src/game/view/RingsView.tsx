import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Mesh, MeshBasicMaterial } from 'three';
import { RINGS } from '@/game/level/rings';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { followRings, recordKey } from '@/state/recordStore';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';

const INTERVAL = 0.1;

/** Enciende el aro que toca y lleva la cuenta de la vuelta. */
export function RingsView({ runtime }: { runtime: GameRuntime }) {
  const glow = useRef<Mesh>(null);
  const wait = useRef(0);
  useFrame(({ clock }, delta) => {
    const { rings } = runtime;
    if (glow.current) {
      glow.current.visible = rings !== null;
      if (rings) {
        const { at, way } = RINGS.rings[rings.next % RINGS.rings.length]!;
        glow.current.position.set(at[0], at[1], at[2]);
        glow.current.rotation.set(0, Math.atan2(way[0], way[2]), 0);
        (glow.current.material as MeshBasicMaterial).opacity =
          0.65 + 0.3 * Math.sin(clock.elapsedTime * 5);
      }
    }
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const shown = useSessionStore.getState().rings;
    if (!rings) {
      if (shown) useSessionStore.setState({ rings: null });
      return;
    }
    const craft = recordKey(useWorldStore.getState().world.id, rings.craft);
    followRings(craft, rings);
    useSessionStore.setState({ rings: { ...rings, craft } });
  });
  return (
    <mesh ref={glow} visible={false}>
      <torusGeometry args={[RINGS.radius - 0.35, 0.3, 12, 64]} />
      {/* Sin bruma: el que toca se ve desde lejos. */}
      <meshBasicMaterial color="#4dffb0" transparent toneMapped={false} fog={false} />
    </mesh>
  );
}
