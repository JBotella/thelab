/** Lo que nota un maniquí al chocar, y lo que le haría a una persona. */

/** s desde el golpe, y g de la cabeza, del pecho y de la cadera. */
export type CrashSample = readonly [time: number, head: number, chest: number, hips: number];

export interface CrashRecord {
  /** Uno nuevo por cada choque. */
  readonly id: number;
  /** m/s a los que iba. */
  readonly speed: number;
  readonly samples: readonly CrashSample[];
}

/** s que dura como mucho la ventana del criterio de lesión en la cabeza. */
const WINDOW = 0.036;
/** Desde aquí, una de cada seis personas tendría una lesión grave en la cabeza. */
export const HEAD_LIMIT = 1000;
/** g que el pecho aguanta unas milésimas. */
export const CHEST_LIMIT = 60;

/**
 * Criterio de lesión en la cabeza (HIC): el mayor valor de duración × (g medios)^2,5 en una ventana
 * de hasta 36 ms. Cuenta más la fuerza que la duración: por eso alargar el golpe salva.
 */
export function headInjury(samples: readonly CrashSample[]): number {
  let most = 0;
  for (let from = 1; from < samples.length; from++) {
    let felt = 0;
    for (let to = from; to < samples.length; to++) {
      const lasts = samples[to]![0] - samples[from - 1]![0];
      if (lasts > WINDOW) break;
      felt += samples[to]![1] * (samples[to]![0] - samples[to - 1]![0]);
      most = Math.max(most, lasts * (felt / lasts) ** 2.5);
    }
  }
  return most;
}

/** El mayor de una columna. */
export const peakOf = (samples: readonly CrashSample[], column: 1 | 2 | 3): number =>
  samples.reduce((most, sample) => Math.max(most, sample[column]), 0);

/** ms seguidos, alrededor de su máximo, en los que la cadera nota más de la décima parte: lo que dura el golpe. */
export function lengthOf(samples: readonly CrashSample[]): number {
  const peak = peakOf(samples, 3);
  const top = samples.findIndex((sample) => sample[3] === peak);
  let [from, to] = [top, top];
  while (from > 0 && samples[from - 1]![3] > peak / 10) from--;
  while (to < samples.length - 1 && samples[to + 1]![3] > peak / 10) to++;
  return (samples[to]![0] - (samples[from - 1] ?? samples[from]!)[0]) * 1000;
}

export function verdictOf(samples: readonly CrashSample[]): string {
  const [head, chest] = [headInjury(samples), peakOf(samples, 2)];
  if (head > HEAD_LIMIT * 3 || chest > CHEST_LIMIT * 3) return 'No sobreviviría nadie';
  if (head > HEAD_LIMIT || chest > CHEST_LIMIT * 1.5) return 'Lesiones muy graves';
  if (head > HEAD_LIMIT * 0.4 || chest > CHEST_LIMIT) return 'Lesiones, pero saldría vivo';
  return 'Saldría por su pie';
}
