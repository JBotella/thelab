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

/** Una máquina grande del laboratorio, con su pupitre y su panel. */
export interface Rig {
  step(dt: number): void;
  /** Aprieta un botón del pupitre. Devuelve lo que se avisa, o null. */
  act(command: string): string | null;
  read(): RigReading;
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
