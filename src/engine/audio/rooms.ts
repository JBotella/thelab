import { seeded } from './blasts';

/** Dónde suena: lo que devuelven las paredes es la mitad de un estampido. */
export type Space = 'hall' | 'room' | 'basement' | 'yard';

interface Room {
  /** s que tarda en apagarse el eco, los graves y los agudos. */
  readonly low: number;
  readonly high: number;
  /** s de los primeros rebotes y su fuerza. */
  readonly echoes: readonly (readonly [seconds: number, share: number])[];
  /** Cuánto del sonido es eco. */
  readonly wet: number;
  /** s hasta que el eco se cierra. */
  readonly closes: number;
}

export const ROOMS: Readonly<Record<Space, Room>> = {
  // La nave: grande, de hormigón y chapa.
  hall: {
    low: 1.7,
    high: 0.7,
    echoes: [
      [0.021, 0.6],
      [0.034, 0.5],
      [0.052, 0.42],
      [0.077, 0.3],
    ],
    wet: 0.36,
    closes: 0.03,
  },
  room: {
    low: 0.6,
    high: 0.3,
    echoes: [
      [0.007, 0.7],
      [0.012, 0.6],
      [0.019, 0.45],
      [0.027, 0.35],
    ],
    wet: 0.34,
    closes: 0.008,
  },
  // El sótano: hormigón por todas partes y techo bajo.
  basement: {
    low: 1.25,
    high: 0.6,
    echoes: [
      [0.009, 0.75],
      [0.016, 0.65],
      [0.026, 0.55],
      [0.041, 0.45],
      [0.06, 0.3],
    ],
    wet: 0.45,
    closes: 0.012,
  },
  // Al aire libre no hay sala: la fachada, y lo que rueda a lo lejos.
  yard: {
    low: 2.4,
    high: 0.35,
    echoes: [
      [0.085, 0.45],
      [0.19, 0.28],
      [0.41, 0.2],
      [0.73, 0.12],
    ],
    wet: 0.15,
    closes: 0.35,
  },
};

/** Lo que devuelve la sala a un golpe, por cada oído. */
export function echoOf(rate: number, space: Space, ear: 0 | 1): Float32Array<ArrayBuffer> {
  const { low, high, echoes, closes } = ROOMS[space];
  const random = seeded(11 + ear * 97 + Object.keys(ROOMS).indexOf(space) * 13);
  const out = new Float32Array(Math.round(rate * low * 0.9));
  let [slow, bass, treble] = [0, 1, 1];
  const [fades, fadesFast] = [low, high].map((seconds) => 10 ** (-3 / (seconds * rate))) as [
    number,
    number,
  ];
  // Los agudos se apagan antes: se parte en dos el ruido y cada mitad lleva su paso.
  const share = 1 - Math.exp((-2 * Math.PI * 900) / rate);
  for (let i = 0; i < out.length; i++) {
    bass *= fades;
    treble *= fadesFast;
    const noise = random() * 2 - 1;
    slow += (noise - slow) * share;
    const fast = noise - slow;
    const opens = 1 - Math.exp(-i / (rate * closes));
    out[i] = opens * (slow * 2.2 * bass + fast * 0.5 * treble);
  }
  for (const [seconds, level] of echoes) {
    // Cada oído lo recibe un poco antes o después.
    const at = Math.round((seconds + (random() - 0.5) * 0.0012) * rate);
    const sign = random() < 0.5 ? -1 : 1;
    // Una pared no es un espejo: el rebote llega algo desparramado.
    for (let k = 0; k < 40 && at + k < out.length; k++)
      out[at + k]! += sign * level * 2.4 * Math.exp(-k / 9) * (0.4 + 0.6 * random());
  }
  // Con la misma energía todas: lo que cambia de una a otra es `wet`.
  const energy = Math.sqrt(out.reduce((sum, value) => sum + value * value, 0));
  return out.map((value) => value / energy);
}
