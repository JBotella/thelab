import { create } from 'zustand';
import { createId } from '@/core/id';
import * as history from '@/editor/history';
import { PLATES } from '@/entities/ballistics/data';
import { createEntity } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import { CANNONS, TARGET_SIZE } from '@/game/level/cannons';
import { ENERGIES, type CannonResult, type Cannons } from '@/game/runtime/Cannons';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from './sessionStore';
import { useWorldStore } from './worldStore';

interface CannonsState {
  readonly isNear: boolean;
  readonly which: Cannons['which'];
  readonly energy: number;
  /** J del banco ahora. */
  readonly stored: number;
  readonly rail: CannonResult | null;
  readonly coil: CannonResult | null;
  /** Índice en CANNON_TARGETS. */
  readonly targets: number;
}

export const useCannons = create<CannonsState>()(() => ({
  isNear: false,
  which: 'both',
  energy: ENERGIES[2],
  stored: 0,
  rail: null,
  coil: null,
  targets: 0,
}));

const say = (notice: string) => useSessionStore.setState({ notice });
/** Lo que ponen los cañones empieza así: es lo que recogen al cambiar las dianas. */
const MARK = 'canon-';

/** Material, en PLATES, y milímetros de cada diana, de la primera a la última. */
export const CANNON_TARGETS: readonly {
  readonly name: string;
  readonly plates: readonly (readonly [string, number])[];
}[] = [
  {
    name: 'Chapas de acero',
    plates: [
      ['Acero', 3],
      ['Acero', 12],
      ['Acero', 50],
    ],
  },
  {
    name: 'Madera, aluminio y gel balístico',
    plates: [
      ['Madera', 50],
      ['Aluminio', 20],
      ['Gel balístico', 600],
    ],
  },
  {
    name: 'Kevlar, vidrio y hormigón',
    plates: [
      ['Kevlar', 10],
      ['Vidrio', 20],
      ['Hormigón', 200],
    ],
  },
];

const ours = (entities: Readonly<Record<EntityId, EntityRecord>>) =>
  Object.values(entities).filter(({ id }) => id.startsWith(MARK));

/** Pone tres dianas en cada calle, nuevas. */
export function placeTargets(): void {
  const { plates } = CANNON_TARGETS[useCannons.getState().targets]!;
  const placed = Object.values(CANNONS.lanes).flatMap((z) =>
    plates.map(([name, millimetres], i): EntityRecord => {
      const made = createEntity('ballistics.target', {
        name: `${name} de ${millimetres >= 100 ? `${millimetres / 10} cm` : `${millimetres} mm`}`,
        anchored: true,
        params: {
          height: TARGET_SIZE,
          plate: PLATES.findIndex((plate) => plate.name === name),
          millimetres,
        },
        transform: {
          position: [CANNONS.targets[i]!, CANNONS.y - TARGET_SIZE * 0.14, z],
        },
      });
      return { ...made, id: (MARK + createId()) as EntityId };
    }),
  );
  useWorldStore.setState((state) => {
    const old = ours(state.world.entities).map(({ id }) => id);
    const bare = history.withoutEntities(state.world, old);
    return history.commit(state, history.withEntities(bare, placed));
  });
}

/** Al acercarse, ya hay dianas. */
export function readyCannons(runtime: GameRuntime): void {
  if (runtime.replay.isOn || ours(useWorldStore.getState().world.entities).length > 0) return;
  placeTargets();
}

export function fireCannons({ cannons }: GameRuntime): void {
  if (cannons.isBusy) return say('Espera: aún no ha acabado el disparo.');
  // Con dianas nuevas, cada disparo se compara con el anterior.
  placeTargets();
  cannons.charge();
}

const NAMES = { rail: 'el de raíl', coil: 'el de bobinas', both: 'los dos a la vez' } as const;
export function nextCannon({ cannons }: GameRuntime): void {
  if (cannons.isBusy) return say('Espera: aún no ha acabado el disparo.');
  const order = ['both', 'rail', 'coil'] as const;
  cannons.which = order[(order.indexOf(cannons.which) + 1) % order.length]!;
  say(`Dispara ${NAMES[cannons.which]}.`);
}

export function changeCannonEnergy({ cannons }: GameRuntime, way: 1 | -1): void {
  if (cannons.isBusy) return say('Espera: aún no ha acabado el disparo.');
  cannons.level = Math.min(ENERGIES.length - 1, Math.max(0, cannons.level + way));
  say(`${cannons.energy / 1000} kJ para cada cañón.`);
}

export function nextTargets({ cannons }: GameRuntime): void {
  if (cannons.isBusy) return say('Espera: aún no ha acabado el disparo.');
  const targets = (useCannons.getState().targets + 1) % CANNON_TARGETS.length;
  useCannons.setState({ targets });
  placeTargets();
  say(`Dianas: ${CANNON_TARGETS[targets]!.name.toLowerCase()}.`);
}
