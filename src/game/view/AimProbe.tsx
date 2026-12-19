import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import { distance } from '@/core/math';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { toggleRunning } from '@/state/editorActions';
import { DOOR, isExploring, toggleDoor, useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { hasMotor, mechanismOf } from '@/systems/mechanics/mechanisms';

const INTERVAL = 0.1;
/** Metros a los que alcanza la mano del jugador. */
const REACH = 4;

/** A pie: detecta la máquina o la persiana que se mira y la acciona con la tecla E. */
export function AimProbe({ runtime }: { runtime: GameRuntime }) {
  const get = useThree((state) => state.get);
  const wait = useRef(0);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const session = useSessionStore.getState();
      if (event.code !== 'KeyE' || event.repeat || !isExploring(session) || !session.aimed) return;
      if (session.aimed === DOOR) toggleDoor();
      else toggleRunning(session.aimed);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      useSessionStore.setState({ aimed: null });
    };
  }, []);

  const findTarget = () => {
    if (!isExploring(useSessionStore.getState())) return null;
    const { camera } = get();
    const origin = camera.position.toArray();
    const hit = runtime.pick(origin, camera.getWorldDirection(new Vector3()).toArray());
    if (!hit || distance(origin, hit.point) > REACH) return null;
    if (hit.onDoor) return DOOR;
    if (!hit.target) return null;
    const mechanism = mechanismOf(hit.target.id, useWorldStore.getState().world);
    return mechanism && (mechanism.live || hasMotor(mechanism)) ? hit.target.id : null;
  };

  useFrame((_, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const aimed = findTarget();
    if (aimed !== useSessionStore.getState().aimed) useSessionStore.setState({ aimed });
  });
  return null;
}
