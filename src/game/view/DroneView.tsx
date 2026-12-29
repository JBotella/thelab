import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { getPart } from '@/entities/registry';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { setControl } from '@/state/editorActions';
import { runKey } from '@/state/keys';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { controlOf } from '@/systems/electricity/terminals';

const INTERVAL = 0.1;

/** Los ganchos del dron que se pilota. */
const hooksOf = (runtime: GameRuntime) =>
  runtime.piecesWith(runtime.piloting!).filter(({ type }) => getPart(type).grips);

/** Las teclas del mando de un dron, y lo que cuenta su cuadro. */
export function DroneView({ runtime }: { runtime: GameRuntime }) {
  const wait = useRef(0);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { piloting } = runtime;
      if (event.repeat || piloting === null || !isExploring(useSessionStore.getState())) return;
      const { world } = useWorldStore.getState();
      runKey(event, {
        release: () => runtime.releaseRemote(),
        view: () => useSessionStore.setState(({ onboard }) => ({ onboard: !onboard })),
        assist: () => {
          const brain = world.entities[piloting];
          if (brain) setControl(piloting, controlOf(world, brain) > 0 ? 0 : 1);
        },
        hook: () => {
          const hooks = hooksOf(runtime);
          const closed = hooks.some((hook) => controlOf(world, hook) > 0);
          for (const { id } of hooks) setControl(id, closed ? 0 : 1);
        },
      });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [runtime]);

  useFrame((_, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const { piloting } = runtime;
    const reading = piloting === null ? null : runtime.droneOf(piloting);
    if (!reading) {
      if (useSessionStore.getState().drone) useSessionStore.setState({ drone: null });
      return;
    }
    const { world } = useWorldStore.getState();
    const hooks = hooksOf(runtime);
    const hook = hooks.length > 0 ? hooks.some((piece) => controlOf(world, piece) > 0) : null;
    useSessionStore.setState({ drone: { ...reading, hook } });
  });
  return null;
}
