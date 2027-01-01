import { create } from 'zustand';
import type { RigId } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { Rig, RigReading } from '@/game/runtime/rigs/Rig';
import { followGoals, type GoalReading } from './goals';
import { useSessionStore } from './sessionStore';

/** Lo que se lee de la máquina que se tiene delante; null si no hay ninguna. */
export const useRigs = create<{
  readonly reading: RigReading | null;
  readonly goals: readonly GoalReading[];
  /** Lo que se le apaga la vista a quien va en la centrifugadora. */
  readonly veil: { readonly grey: number; readonly tunnel: number } | null;
}>()(() => ({ reading: null, goals: [], veil: null }));

export function pressRig(runtime: GameRuntime, id: RigId, command: string): void {
  const rig: Rig = runtime.rigs[id];
  const notice = rig.act(command);
  if (notice) useSessionStore.setState({ notice });
}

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
  const shown = useRigs.getState();
  if (reading || shown.reading || veil || shown.veil) useRigs.setState({ reading, goals, veil });
}
