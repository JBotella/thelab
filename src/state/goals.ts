import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { sound } from '@/engine/audio/SoundEngine';
import type { RigId } from '@/game/level/types';
import { GOALS, type Goal } from '@/game/runtime/rigs/goals';
import type { Rig } from '@/game/runtime/rigs/Rig';
import { useSessionStore } from './sessionStore';

/** Retos conseguidos en este equipo, como `máquina/número`. No van en el laboratorio. */
export const useGoals = create<{ readonly done: readonly string[] }>()(
  persist(() => ({ done: [] as readonly string[] }), { name: 'the-lab/goals', version: 1 }),
);

export interface GoalReading {
  readonly text: string;
  readonly isDone: boolean;
}

/** Los retos de la máquina que se tiene delante. El que se acaba de cumplir, se marca y se avisa. */
export function followGoals(id: RigId, rig: Rig): readonly GoalReading[] {
  const goals = GOALS[id] as readonly Goal<Rig>[];
  return goals.map(({ text, isMet }, i) => {
    const key = `${id}/${i}`;
    const { done } = useGoals.getState();
    if (done.includes(key)) return { text, isDone: true };
    if (!isMet(rig)) return { text, isDone: false };
    useGoals.setState({ done: [...done, key] });
    useSessionStore.setState({ notice: `¡Reto conseguido! ${text}.` });
    sound.play('link');
    return { text, isDone: true };
  });
}
