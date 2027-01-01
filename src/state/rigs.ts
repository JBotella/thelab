import { create } from 'zustand';
import type { RigId, TunerId } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { Rig, RigReading, RigSetting } from '@/game/runtime/rigs/Rig';
import { cannonSettings, fireCannons } from './cannons';
import { armCatapult, catapultSettings, fireCatapult, rideCatapult } from './catapult';
import { gunSettings } from './handGun';
import { followGoals, type GoalReading } from './goals';
import { enterExplore, openTuner, useSessionStore } from './sessionStore';
import { pressDown, pressSettings, raisePress, takeMine } from './press';
import { renewTub, throwSolid, tubSettings } from './tub';
import { nextModel, tiltModel, toggleTunnel, tunnelSettings } from './tunnel';
import { coilSettings, toggleCoil } from './tesla';

/** Lo que se lee de la máquina que se tiene delante; null si no hay ninguna. */
export const useRigs = create<{
  readonly reading: RigReading | null;
  readonly goals: readonly GoalReading[];
  /** Los ajustes de la que los tiene abiertos. */
  readonly tuner: {
    readonly title: string;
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

/** Lo que no comparte pupitre con las demás. */
const OTHERS: Readonly<
  Record<
    Exclude<TunerId, RigId>,
    {
      readonly title: string;
      readonly settings: (runtime: GameRuntime) => readonly RigSetting[];
      readonly commands: Readonly<Record<string, (runtime: GameRuntime) => void>>;
    }
  >
> = {
  press: {
    title: 'Prensa de 2000 t',
    settings: pressSettings,
    commands: { press: pressDown, raise: raisePress, out: takeMine },
  },
  tesla: { title: 'Bobina de Tesla', settings: coilSettings, commands: { power: toggleCoil } },
  gun: { title: 'Cañón de mano', settings: gunSettings, commands: {} },
  tub: {
    title: 'Cuba de reacción',
    settings: tubSettings,
    commands: { throw: throwSolid, renew: renewTub },
  },
  tunnel: {
    title: 'Túnel de viento',
    settings: tunnelSettings,
    commands: {
      power: toggleTunnel,
      model: (runtime) => nextModel((id) => runtime.poseOf(id)),
      down: (runtime) => tiltModel((id) => runtime.poseOf(id), -1),
      up: (runtime) => tiltModel((id) => runtime.poseOf(id), 1),
    },
  },
  catapult: {
    title: 'Catapulta',
    settings: catapultSettings,
    commands: {
      fire: fireCatapult,
      arm: (runtime) => (runtime.catapult.isBusy ? undefined : armCatapult(runtime)),
      // El panel se cierra: desde la honda se mira alrededor.
      ride: (runtime) => {
        closeTuner();
        rideCatapult(runtime);
      },
    },
  },
  cannons: {
    title: 'Cañones eléctricos',
    settings: cannonSettings,
    commands: { fire: fireCannons },
  },
};
const isOther = (id: TunerId): id is keyof typeof OTHERS => id in OTHERS;

export function tunerOf(runtime: GameRuntime, id: TunerId) {
  if (isOther(id)) {
    const { title, settings, commands } = OTHERS[id];
    return {
      ...{ title, settings: settings(runtime) },
      press: (command: string) => commands[command]?.(runtime),
    };
  }
  const rig: Rig = runtime.rigs[id];
  return {
    ...{ title: rig.read().title, settings: rig.settings() },
    press: (command: string) => pressRig(runtime, id, command),
  };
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
  const tuner = tuning && tunerOf(runtime, tuning);
  const shown = useRigs.getState();
  if (reading || shown.reading || tuner || shown.tuner || veil || shown.veil)
    useRigs.setState({ reading, goals, tuner, veil });
}
