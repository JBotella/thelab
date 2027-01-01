import { create } from 'zustand';
import type { RigId } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { Rig, RigReading } from '@/game/runtime/rigs/Rig';
import { useSessionStore } from './sessionStore';

/** Lo que se lee de la máquina que se tiene delante; null si no hay ninguna. */
export const useRigs = create<{
  readonly reading: RigReading | null;
  /** Lo que se le apaga la vista a quien va en la centrifugadora. */
  readonly veil: { readonly grey: number; readonly tunnel: number } | null;
}>()(() => ({ reading: null, veil: null }));

export function pressRig(runtime: GameRuntime, id: RigId, command: string): void {
  const rig: Rig = runtime.rigs[id];
  const notice = rig.act(command);
  if (notice) useSessionStore.setState({ notice });
}

/** Pone al día el panel con la que se tiene delante. */
export function readRigs(runtime: GameRuntime): void {
  const { centrifuge } = runtime.rigs;
  // Desde la cabina se pasa por delante de otras.
  const rig: Rig | undefined = centrifuge.isAboard
    ? centrifuge
    : Object.values(runtime.rigs as Record<string, Rig>).find((one) => one.watches(runtime.eye));
  const reading = rig?.read() ?? null;
  const { veil } = centrifuge;
  const shown = useRigs.getState();
  if (reading || shown.reading || veil || shown.veil) useRigs.setState({ reading, veil });
}
