import type { Vec3 } from '@/core/math';

/** Lo que se lee junto a una máquina. */
export interface RigReading {
  readonly title: string;
  readonly rows: readonly (readonly [label: string, value: string])[];
  /** Curvas con el mismo eje horizontal. */
  readonly chart?: RigChart;
  readonly verdict?: string;
  readonly note?: string;
}
export interface RigChart {
  readonly label: string;
  readonly x: string;
  readonly y: string;
  readonly lines: readonly (readonly (readonly [number, number])[])[];
}

/** Algo que se ajusta a gusto en el panel de la máquina. */
export type RigSetting =
  | {
      readonly kind: 'range';
      readonly label: string;
      readonly value: number;
      readonly min: number;
      readonly max: number;
      readonly step: number;
      readonly format: (value: number) => string;
      readonly set: (value: number) => void;
      readonly hint?: string;
    }
  | {
      readonly kind: 'choice';
      readonly label: string;
      readonly value: string;
      readonly options: readonly string[];
      readonly set: (name: string) => void;
      readonly hint?: string;
    }
  /** Lo mismo que un botón del pupitre. */
  | { readonly kind: 'action'; readonly label: string; readonly command: string };

/** Una máquina grande del laboratorio, con su pupitre y su panel. */
export interface Rig {
  step(dt: number): void;
  /** Aprieta un botón del pupitre. Devuelve lo que se avisa, o null. */
  act(command: string): string | null;
  read(): RigReading;
  /** Lo que se puede ajustar libremente, más allá de los botones. */
  settings(): readonly RigSetting[];
  /** Desde dónde se ve su panel. */
  watches(eye: Vec3): boolean;
  /** Lo que zumba: de 0 a 1, y Hz. */
  readonly hums?: readonly { readonly at: Vec3; readonly level: number; readonly pitch: number }[];
  /** La simulación vuelve al principio. */
  reset?(): void;
}

/** Con coma y punto de millar, y como mucho esos decimales. */
export const digits = (value: number, most = 0): string =>
  value.toLocaleString('es', { maximumFractionDigits: most, minimumFractionDigits: most });
/** El siguiente de una lista, y vuelta a empezar. */
export const after = <T>(list: readonly T[], one: T): T =>
  list[(list.indexOf(one) + 1) % list.length]!;
/** El siguiente número de una lista a partir de uno cualquiera, y vuelta a empezar. */
export const nextIn = (list: readonly number[], value: number): number => {
  const at = list.indexOf(value);
  if (at >= 0) return list[(at + 1) % list.length]!;
  return [...list].sort((a, b) => a - b).find((one) => one > value) ?? list[0]!;
};

/** Mando que va de `min` a `max`. Lo que se pone fuera de ahí se queda en el borde. */
export const range = (
  label: string,
  value: number,
  [min, max, step]: readonly [number, number, number],
  format: (value: number) => string,
  set: (value: number) => void,
  hint?: string,
): RigSetting => ({
  ...{ kind: 'range', label, value, min, max, step, format },
  set: (next: number) => set(Math.min(max, Math.max(min, next))),
  ...(hint && { hint }),
});
/** Uno de una lista, por su nombre. */
export const choice = <T extends { readonly name: string }>(
  label: string,
  list: readonly T[],
  value: string,
  set: (one: T) => void,
  hint?: string,
): RigSetting => ({
  ...{ kind: 'choice', label, value, options: list.map(({ name }) => name) },
  set: (name: string) => {
    const found = list.find((one) => one.name === name);
    if (found) set(found);
  },
  ...(hint && { hint }),
});
/** Sí o no. */
export const toggle = (label: string, value: boolean, set: (on: boolean) => void): RigSetting =>
  choice(label, YES_NO, value ? 'Sí' : 'No', ({ name }) => set(name === 'Sí'));
const YES_NO = [{ name: 'Sí' }, { name: 'No' }] as const;
export const action = (label: string, command: string): RigSetting => ({
  ...{ kind: 'action', label, command },
});
/** Con su unidad. */
export const unit =
  (name: string, most = 0, times = 1) =>
  (value: number): string =>
    `${digits(value * times, most)} ${name}`;
