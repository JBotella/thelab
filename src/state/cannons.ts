import { create } from 'zustand';
import { createId } from '@/core/id';
import * as history from '@/editor/history';
import { PLATES } from '@/entities/ballistics/data';
import { createEntity } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import { CANNONS, TARGET_SIZE } from '@/game/level/cannons';
import { ENERGIES, type CannonResult, type Cannons } from '@/game/runtime/Cannons';
import { action, choice, digits, range, unit, type RigSetting } from '@/game/runtime/rigs/Rig';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from './sessionStore';
import { useWorldStore } from './worldStore';

/** Material, en PLATES, y milímetros de cada diana, de la primera a la última. */
type Plates = readonly (readonly [material: string, millimetres: number])[];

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
  /** Las puestas a gusto, en vez de esas. */
  readonly custom: Plates | null;
}

export const useCannons = create<CannonsState>()(() => ({
  isNear: false,
  which: 'both',
  energy: ENERGIES[2],
  stored: 0,
  rail: null,
  coil: null,
  targets: 0,
  custom: null,
}));

const say = (notice: string) => useSessionStore.setState({ notice });
/** Lo que ponen los cañones empieza así: es lo que recogen al cambiar las dianas. */
const MARK = 'canon-';

export const CANNON_TARGETS: readonly {
  readonly name: string;
  readonly plates: Plates;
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

/** Las que hay puestas. */
export const targetsOf = ({ targets, custom }: Pick<CannonsState, 'targets' | 'custom'>) =>
  custom ? { name: 'A tu gusto', plates: custom } : CANNON_TARGETS[targets]!;

const ours = (entities: Readonly<Record<EntityId, EntityRecord>>) =>
  Object.values(entities).filter(({ id }) => id.startsWith(MARK));

/** Pone tres dianas en cada calle, nuevas. */
export function placeTargets(): void {
  const { plates } = targetsOf(useCannons.getState());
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
  const { energy } = cannons;
  cannons.energy =
    (way > 0
      ? ENERGIES.find((one) => one > energy)
      : [...ENERGIES].reverse().find((one) => one < energy)) ?? energy;
  say(`${digits(cannons.energy / 1000)} kJ para cada cañón.`);
}

export function nextTargets({ cannons }: GameRuntime): void {
  if (cannons.isBusy) return say('Espera: aún no ha acabado el disparo.');
  const targets = (useCannons.getState().targets + 1) % CANNON_TARGETS.length;
  useCannons.setState({ targets, custom: null });
  placeTargets();
  say(`Dianas: ${CANNON_TARGETS[targets]!.name.toLowerCase()}.`);
}

const WHICH = [
  { name: 'Los dos', id: 'both' },
  { name: 'Solo el de raíl', id: 'rail' },
  { name: 'Solo el de bobinas', id: 'coil' },
] as const;
const ORDER = ['Primera', 'Segunda', 'Tercera'] as const;

/** Lo que se ajusta en los cañones. Mientras disparan, nada. */
export function cannonSettings({ cannons }: GameRuntime): readonly RigSetting[] {
  if (cannons.isBusy) return [];
  const { plates } = targetsOf(useCannons.getState());
  const change = (i: number, plate: Plates[number]) => {
    useCannons.setState({ custom: plates.map((one, k) => (k === i ? plate : one)) });
    placeTargets();
  };
  return [
    action('Disparar', 'fire'),
    choice(
      'Dispara',
      WHICH,
      WHICH.find(({ id }) => id === cannons.which)!.name,
      ({ id }) => (cannons.which = id),
    ),
    range(
      'Energía para cada uno',
      cannons.energy / 1000,
      [5, 400, 5],
      unit('kJ'),
      (kilojoules) => (cannons.energy = kilojoules * 1000),
      `${digits(cannons.energy / 1000)} kJ son los de un coche de una tonelada a ${digits(Math.sqrt((2 * cannons.energy) / 1000) * 3.6)} km/h.`,
    ),
    range(
      'Peso del proyectil',
      cannons.mass * 1000,
      [10, 130, 5],
      unit('g'),
      (grams) => (cannons.mass = grams / 1000),
      'De acero y siempre de 18 mm: si pesa más, es más largo.',
    ),
    ...plates.flatMap(([material, millimetres], i) => [
      choice(`${ORDER[i]} diana`, PLATES, material, ({ name }) => change(i, [name, millimetres])),
      range(
        `Grosor de la ${ORDER[i]!.toLowerCase()}`,
        millimetres,
        [1, 1000, 1],
        unit('mm'),
        (thick) => change(i, [material, thick]),
      ),
    ]),
  ];
}
