import { create } from 'zustand';
import type { RigId } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { Rig, RigReading, RigSetting } from '@/game/runtime/rigs/Rig';
import { followGoals, type GoalReading } from './goals';
import { enterExplore, openTuner, useSessionStore } from './sessionStore';

/** Lo que se lee de la máquina que se tiene delante; null si no hay ninguna. */
export const useRigs = create<{
  readonly reading: RigReading | null;
  readonly goals: readonly GoalReading[];
  /** Los ajustes de la que los tiene abiertos. */
  readonly tuner: {
    readonly settings: readonly RigSetting[];
    readonly press: (command: string) => void;
  } | null;
  /** Lo que se le apaga la vista a quien va en la centrifugadora. */
  readonly veil: { readonly grey: number; readonly tunnel: number } | null;
}>()(() => ({ reading: null, goals: [], tuner: null, veil: null }));

export function pressRig(runtime: GameRuntime, id: RigId, command: string): void {
  if (command === 'settings') return openTuner(id);
  const rig: Rig = runtime.rigs[id];
  const notice = rig.act(command);
  if (notice) useSessionStore.setState({ notice });
}

/** Cierra los ajustes y se vuelve a coger el mando. */
export const closeTuner = (): void => enterExplore();

/** Pone al día el panel con la que se tiene delante. */
export function readRigs(runtime: GameRuntime): void {
  const { centrifuge } = runtime.rigs;
  // Desde la cabina se pasa por delante de otras.
  const all = Object.entries(runtime.rigs as Record<string, Rig>) as [RigId, Rig][];
  const found = centrifuge.isAboard
    ? (['centrifuge', centrifuge] as const)
    : all.find(([, one]) => one.watches(runtime.eye));
  const reading = found?.[1].read() ?? null;
  const goals = found ? followGoals(found[0], found[1]) : [];
  const { veil } = centrifuge;
  const { tuning } = useSessionStore.getState();
  const tuner = tuning && {
    settings: runtime.rigs[tuning].settings(),
    press: (command: string) => pressRig(runtime, tuning, command),
  };
  const shown = useRigs.getState();
  if (reading || shown.reading || tuner || shown.tuner || veil || shown.veil)
    useRigs.setState({ reading, goals, tuner, veil });
}
