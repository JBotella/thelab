import type { SprintReading } from './Sprint';

/** Lo mejor que ha hecho un coche en la recta; null, lo que aún no ha hecho. */
export interface Best {
  /** s en llegar a 100 km/h, a los 400 m y a la meta. */
  readonly hundred: number | null;
  readonly split: number | null;
  readonly finish: number | null;
  /** m/s */
  readonly top: number | null;
}

export const NO_BEST: Best = { hundred: null, split: null, finish: null, top: null };

/** Lo que vale de una tanda. La punta, solo si se llega a la meta. */
export const marksOf = ({ hundred, split, finish, top }: SprintReading): Best => ({
  hundred,
  split: split?.time ?? null,
  finish: finish?.time ?? null,
  top: finish ? top : null,
});

const pick = (a: number | null, b: number | null, better: (a: number, b: number) => number) =>
  a === null || b === null ? (a ?? b) : better(a, b);

export const improve = (best: Best, run: Best): Best => ({
  hundred: pick(best.hundred, run.hundred, Math.min),
  split: pick(best.split, run.split, Math.min),
  finish: pick(best.finish, run.finish, Math.min),
  top: pick(best.top, run.top, Math.max),
});

export const sameBest = (a: Best, b: Best) =>
  a.hundred === b.hundred && a.split === b.split && a.finish === b.finish && a.top === b.top;
