import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { isSled } from '@/editor/onRail';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { followSled, recordKey } from '@/state/recordStore';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';

const INTERVAL = 0.1;
/** s que se queda a la vista el resultado de una que iba sola. */
const LINGERS = 25;

/** Lleva al panel la vagoneta en la que se va o, a pie, la que corre sola. */
export function SledView({ runtime }: { runtime: GameRuntime }) {
  const wait = useRef(0);
  const shown = useRef({ key: '', since: 0 });
  useFrame(({ clock }, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const { world } = useWorldStore.getState();
    const trials = Object.values(world.entities).flatMap((piece) => {
      const trial = isSled(piece) ? runtime.sledOf(piece.id) : null;
      return trial
        ? [
            {
              ...trial,
              sled: recordKey(world.id, piece.id),
              id: piece.id,
              aboard: piece.id === runtime.driving,
            },
          ]
        : [];
    });
    for (const trial of trials) followSled(trial.sled, trial);
    const aboard = trials.find((trial) => trial.aboard);
    const alone =
      trials.find(({ state }) => state === 'running') ??
      trials.find(({ state }) => state === 'done');
    let current = aboard ?? alone ?? null;
    const key = current ? `${current.id}:${current.state}` : '';
    if (key !== shown.current.key) shown.current = { key, since: clock.elapsedTime };
    const isOld = clock.elapsedTime - shown.current.since > LINGERS;
    if (!aboard && current?.state === 'done' && isOld) current = null;
    if (current || useSessionStore.getState().sled) useSessionStore.setState({ sled: current });
  });
  return null;
}
