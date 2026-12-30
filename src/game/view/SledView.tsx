import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { isSled } from '@/editor/onRail';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { followSled, recordKey } from '@/state/recordStore';
import { endChase } from '@/state/sled';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';

const INTERVAL = 0.1;
/** s que se queda a la vista el resultado de una que iba sola. */
const LINGERS = 25;
/** s que se sigue mirando desde fuera la que se ha parado. */
const STAYS = 8;

/** Lleva al panel la vagoneta en la que se va o, a pie, la que corre sola. */
export function SledView({ runtime }: { runtime: GameRuntime }) {
  const wait = useRef(0);
  const shown = useRef({ key: '', since: 0 });
  const states = useRef(new Map<string, string>());
  /** La última que ha terminado. */
  const latest = useRef('');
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
    // Se apunta una vez, al acabar: así se pueden borrar las marcas.
    for (const trial of trials) {
      if (trial.state === 'done' && states.current.get(trial.id) === 'running') {
        followSled(trial.sled, trial);
        latest.current = trial.id;
      }
      states.current.set(trial.id, trial.state);
    }
    const aboard = trials.find((trial) => trial.aboard);
    const alone =
      trials.find(({ state }) => state === 'running') ??
      trials.find(({ state, id }) => state === 'done' && id === latest.current);
    let current = aboard ?? alone ?? null;
    const key = current ? `${current.id}:${current.state}` : '';
    if (key !== shown.current.key) shown.current = { key, since: clock.elapsedTime };
    // Al terminar se ve parada un rato, y la vista vuelve sola.
    const since = clock.elapsedTime - shown.current.since;
    const { chasing } = useSessionStore.getState();
    const chased = trials.find(({ id }) => id === chasing);
    if (chasing !== null && (chased ? chased.state === 'done' && since > STAYS : true)) endChase();
    const isOld = clock.elapsedTime - shown.current.since > LINGERS;
    if (!aboard && current?.state === 'done' && isOld) current = null;
    if (current || useSessionStore.getState().sled) useSessionStore.setState({ sled: current });
  });
  return null;
}
