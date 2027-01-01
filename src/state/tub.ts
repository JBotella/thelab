import { create } from 'zustand';
import { getPart } from '@/entities/registry';
import { INDICATORS, SUBSTANCES } from '@/entities/substances';
import type { EntityId, EntityRecord, PartParams } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { action, choice, digits, range, type RigSetting } from '@/game/runtime/rigs/Rig';
import { formatGrams } from './dose';
import { addSolid, retune } from './editorActions';
import { mechanismOf } from '@/systems/mechanics/mechanisms';
import { openTuner, useSessionStore } from './sessionStore';
import { useWorldStore } from './worldStore';

const SOLIDS = SUBSTANCES.filter(({ solid }) => solid);
const SODIUM = SUBSTANCES.findIndex(({ name }) => name === 'Sodio');

/** La cuba que se está usando a pie, y lo que se le va a echar. */
export const useTub = create<{
  readonly id: EntityId | null;
  readonly solid: number;
  readonly grams: number;
}>()(() => ({ id: null, solid: SODIUM, grams: 5 }));

/** No se coge con la mano, como un vaso: llena pesa decenas de kilos. Se usa donde está. */
export const isTub = ({ type }: EntityRecord): boolean => type === 'chemistry.tub';

export function openTub(id: EntityId): void {
  useTub.setState({ id });
  openTuner('tub');
}

const tubOf = (): EntityRecord | undefined => {
  const { id } = useTub.getState();
  return id === null ? undefined : useWorldStore.getState().world.entities[id];
};

/** La deja como al principio, entera y con lo que se ha elegido: lo que había se tira. */
export function renewTub(): void {
  const tub = tubOf();
  if (!tub) return;
  useWorldStore.setState((state) => {
    const { world } = state;
    const all = new Set((mechanismOf(tub.id, world)?.entities ?? [tub]).map(({ id }) => id));
    return { ...state, world: { ...world, running: world.running.filter((id) => !all.has(id)) } };
  });
}

function refill(params: Partial<PartParams>): void {
  const tub = tubOf();
  if (!tub) return;
  renewTub();
  retune(tub.id, { ...tub.params, ...params } as PartParams);
}

export function throwSolid(runtime: GameRuntime): void {
  const tub = tubOf();
  if (!tub) return;
  const { solid, grams } = useTub.getState();
  if (runtime.isBroken(tub.id) || runtime.isGone(tub.id)) {
    const notice = 'La cuba se ha roto: pulsa «Empezar de nuevo».';
    return useSessionStore.setState({ notice });
  }
  addSolid(tub.id, solid, grams);
}

const named = (names: readonly string[]) => names.map((name, index) => ({ name, index }));
const CONTENTS = named(SUBSTANCES.map(({ name }) => name));
const COLORS = named(INDICATORS);

export function tubSettings(runtime: GameRuntime): readonly RigSetting[] {
  const tub = tubOf();
  if (!tub) return [];
  const { solid, grams } = useTub.getState();
  const { params } = tub;
  const mixture = runtime.isGone(tub.id) ? null : runtime.mixtureOf(tub);
  const reading = mixture?.reading;
  const now = reading
    ? `Ahora: ${digits(reading.volume, 1)} L, pH ${digits(reading.ph, 1)}, ${digits(reading.temperature, 1)} °C`
    : 'Se ha roto: pulsa «Empezar de nuevo».';
  const strong = getPart(tub.type).params.find(({ key }) => key === 'concentration')!;
  const { name } = SUBSTANCES[solid]!;
  return [
    action(`Echar ${formatGrams(grams)} de ${name.toLowerCase()}`, 'throw'),
    action('Empezar de nuevo', 'renew'),
    choice('Sólido', SOLIDS, name, (one) => useTub.setState({ solid: SUBSTANCES.indexOf(one) })),
    range(
      'Cantidad',
      grams,
      [1, 500, 1],
      formatGrams,
      (value) => useTub.setState({ grams: value }),
      now,
    ),
    choice('Líquido', CONTENTS, CONTENTS[params.substance!]!.name, ({ index }) =>
      refill({ substance: index }),
    ),
    range(
      'Lleno al empezar',
      params.fill!,
      [0, 100, 5],
      (value) => `${digits(value)} %`,
      (fill) => refill({ fill }),
    ),
    range(
      'Concentración',
      params.concentration!,
      [strong.min, strong.max, 0.1],
      (value) => `${digits(value, 1)} mol/L`,
      (concentration) => refill({ concentration }),
    ),
    choice('Indicador', COLORS, COLORS[params.indicator!]!.name, ({ index }) =>
      refill({ indicator: index }),
    ),
  ];
}
