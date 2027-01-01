import { distance, type Vec3 } from '@/core/math';

/** Lo que da una bobina de Tesla, según su potencia. */

/** m de chispa por raíz de W: la regla con la que se diseñan, 1,7 pulgadas por raíz de vatio. */
const REACHES = 1.7 * 0.0254;
export const sparkLength = (watts: number): number => REACHES * Math.sqrt(Math.max(0, watts));

/** V/m con los que el aire se rompe y salta la chispa. */
export const BREAKDOWN = 3e6;
/** V del anillo de radio `radius`: los que ponen el aire de su superficie a punto de romperse. */
export const topVoltage = (watts: number, radius: number): number =>
  // Con poca potencia no llega: crece como su chispa.
  BREAKDOWN * radius * 0.35 * Math.min(1, sparkLength(watts) / 3);

/** V/m a `away` m del centro del anillo, como el de una esfera cargada. */
export const fieldAt = (volts: number, radius: number, away: number): number =>
  (volts * radius) / Math.max(radius, away) ** 2;

export interface Goal {
  readonly id: string;
  readonly at: Vec3;
}

/**
 * Adónde va una chispa: al aire le cuesta menos romperse por el camino más corto. `luck`, de 0 a 1,
 * deja que a veces gane otro casi igual de cerca. Null si no llega a nada.
 */
export function strikeGoal(
  from: Vec3,
  radius: number,
  reach: number,
  goals: readonly Goal[],
  luck: number,
): Goal | null {
  const near = goals
    .map((goal) => ({ goal, away: distance(from, goal.at) - radius }))
    .filter(({ away }) => away <= reach)
    .sort((a, b) => a.away - b.away);
  if (near.length === 0) return null;
  const weights = near.map(({ away }) => Math.exp(-(away - near[0]!.away) / 0.18));
  let left = luck * weights.reduce((sum, weight) => sum + weight, 0);
  for (const [i, weight] of weights.entries()) {
    left -= weight;
    if (left <= 0) return near[i]!.goal;
  }
  return near[0]!.goal;
}

/** «Himno de la alegría», de Beethoven: nota MIDI y lo que dura, en negras. */
export const TUNE: readonly (readonly [number, number])[] = [
  ...([64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64] as const).map((n) => [n, 1] as const),
  [64, 1.5],
  [62, 0.5],
  [62, 2],
  ...([64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64] as const).map((n) => [n, 1] as const),
  [62, 1.5],
  [60, 0.5],
  [60, 2],
];
/** s de cada negra. */
const BEAT = 0.42;
export const TUNE_LASTS = TUNE.reduce((sum, [, beats]) => sum + beats * BEAT, 0);
const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** La nota que suena a los `time` s, en Hz; null en el silencio que separa dos. */
export function noteAt(time: number): number | null {
  let left = ((time % TUNE_LASTS) + TUNE_LASTS) % TUNE_LASTS;
  for (const [midi, beats] of TUNE) {
    const lasts = beats * BEAT;
    if (left < lasts) return left < lasts - 0.05 ? hertz(midi) : null;
    left -= lasts;
  }
  return null;
}
