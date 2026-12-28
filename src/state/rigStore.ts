import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  AIRS,
  APPARENTS,
  BARLOWS,
  EYEPIECES,
  LIMITS,
  MODELS,
  SKIES,
  TUBES,
  type Rig,
} from '@/systems/astronomy/optics';

interface RigState {
  /** Se mira por el telescopio de uno, y no por el sencillo. */
  readonly mine: boolean;
  readonly rig: Rig;
}

const FIRST: RigState = {
  mine: false,
  rig: MODELS.find(({ name }) => name.includes('200/1200'))!.rig,
};

const between = (value: unknown, [low, high]: readonly [number, number], other: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.round(Math.min(Math.max(value, low), high))
    : other;
const oneOf = (list: readonly number[], value: unknown, other: number) =>
  list.includes(value as number) ? (value as number) : other;

/** Lo pedido, si se puede montar; lo que no, como estaba. */
export function mount(wanted: Partial<Rig>, old: Rig): Rig {
  return {
    tube: wanted.tube && Object.hasOwn(TUBES, wanted.tube) ? wanted.tube : old.tube,
    aperture: between(wanted.aperture, LIMITS.aperture, old.aperture),
    focal: between(wanted.focal, LIMITS.focal, old.focal),
    eyepiece: oneOf(EYEPIECES, wanted.eyepiece, old.eyepiece),
    apparent: oneOf(APPARENTS, wanted.apparent, old.apparent),
    barlow: oneOf(BARLOWS, wanted.barlow, old.barlow),
    air: oneOf([...AIRS.keys()], wanted.air, old.air),
    sky: oneOf([...SKIES.keys()], wanted.sky, old.sky),
  };
}

export const useRig = create<RigState>()(
  persist((): RigState => FIRST, {
    name: 'the-lab/telescope',
    version: 1,
    merge: (saved, initial) => {
      const { mine, rig } = (saved ?? {}) as Partial<RigState>;
      return { mine: mine === true, rig: mount(rig ?? {}, initial.rig) };
    },
  }),
);

export const lookThroughMine = (mine: boolean) => useRig.setState({ mine });
export const changeRig = (changes: Partial<Rig>) =>
  useRig.setState(({ rig }) => ({ rig: mount(changes, rig) }));

/** Pone el ocular siguiente: hacia arriba, con más aumento. */
export function stepEyepiece(step: number): void {
  const at = EYEPIECES.findIndex((one) => one === useRig.getState().rig.eyepiece) + step;
  changeRig({ eyepiece: EYEPIECES[Math.min(Math.max(at, 0), EYEPIECES.length - 1)]! });
}
