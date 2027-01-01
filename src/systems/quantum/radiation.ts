/** Lo que sale de una fuente radiactiva, lo que lo para y el rastro que deja en una cámara de niebla. */

export type Ray = 'alpha' | 'beta' | 'gamma' | 'muon';

export interface Source {
  readonly name: string;
  readonly ray: Ray | null;
  /** MeV: la de las alfas y las gammas, o la mayor de las betas, que salen de todas. */
  readonly energy: number;
  /** Las que llegan al contador cada segundo, sin nada por medio. */
  readonly rate: number;
  readonly about: string;
}

export const SOURCES: readonly Source[] = [
  {
    ...{ name: 'Sin fuente', ray: null, energy: 0, rate: 0 },
    about: 'Lo que hay siempre: muones que llegan del cielo y el radón del aire.',
  },
  {
    ...{ name: 'Americio-241', ray: 'alpha', energy: 5.49, rate: 140 },
    about: 'Alfas: núcleos de helio. Trazos gordos, rectos y todos igual de cortos.',
  },
  {
    ...{ name: 'Estroncio-90', ray: 'beta', energy: 2.28, rate: 220 },
    about: 'Betas: electrones. Trazos finos y largos, que se tuercen al chocar.',
  },
  {
    ...{ name: 'Cobalto-60', ray: 'gamma', energy: 1.25, rate: 70 },
    about: 'Gammas: luz. No deja rastro; lo dejan los pocos electrones que arranca.',
  },
];

export interface Shield {
  readonly name: string;
  readonly color: string;
  /** g/cm², y cm⁻¹ por cm: la parte de las gammas que frena es 1 − e^(−stops). */
  readonly grams: number;
  readonly stops: number;
}
export const SHIELDS: readonly Shield[] = [
  { name: 'Nada', color: '#00000000', grams: 0, stops: 0 },
  { name: 'Papel, 0,1 mm', color: '#f4f0e2', grams: 0.008, stops: 0.0005 },
  { name: 'Aluminio, 5 mm', color: '#c4cbd0', grams: 1.35, stops: 0.074 },
  { name: 'Plomo, 5 cm', color: '#6d757c', grams: 56.7, stops: 3.3 },
];

/** g/cm³ del aire. */
const AIR = 0.0012;
/** cm que recorre una alfa en el aire: la regla de Geiger. */
export const alphaRange = (mev: number): number => 0.318 * mev ** 1.5;
/** g/cm² que atraviesa un electrón antes de pararse: la fórmula de Katz y Penfold. */
export const betaRange = (mev: number): number =>
  mev <= 0 ? 0 : 0.412 * mev ** (1.265 - 0.0954 * Math.log(mev));
/** Lo mismo de una alfa: en algo más pesado que el aire, casi los mismos g/cm². */
const alphaGrams = (mev: number) => alphaRange(mev) * AIR * 1.1;

/** Parte de las de una fuente que pasa un blindaje. */
export function passes({ ray, energy }: Source, { grams, stops }: Shield): number {
  if (ray === 'alpha') return grams >= alphaGrams(energy) ? 0 : 1;
  if (ray === 'gamma') return Math.exp(-stops);
  if (ray !== 'beta') return 1;
  // Salen de todas las energías, más de las medianas: pasan las que llegan al otro lado.
  const STEPS = 60;
  let [through, all] = [0, 0];
  for (let i = 0; i < STEPS; i++) {
    const mev = ((i + 0.5) / STEPS) * energy;
    const many = spectrum(mev / energy);
    all += many;
    if (betaRange(mev) > grams) through += many;
  }
  return through / all;
}
const spectrum = (share: number) => Math.sqrt(share) * (1 - share) ** 2 * (share + 0.35);
function betaEnergy(most: number, random: () => number): number {
  for (let i = 0; i < 60; i++) {
    const share = random();
    if (random() * 0.3 < spectrum(share)) return Math.max(0.03, share * most);
  }
  return most * 0.35;
}

/** Un rastro: puntos en cm, desde la esquina de la cámara, y cómo se ve. */
export interface Track {
  readonly ray: Ray;
  readonly points: readonly (readonly [number, number])[];
  /** Gotas por cm, y cm de ancho. */
  readonly drops: number;
  readonly wide: number;
}

/** Medidas de la cámara por dentro, en cm, y donde están la fuente y el blindaje. */
export const CHAMBER_CM = { wide: 60, deep: 45, source: [4, 22.5], shield: 6 } as const;
/** T del imán. */
export const MAGNET = 0.03;
const STEP = 0.5;

const isInside = (x: number, y: number) =>
  x >= 0 && x <= CHAMBER_CM.wide && y >= 0 && y <= CHAMBER_CM.deep;

/** El camino de un electrón: el imán lo curva, y cada choque lo tuerce, más cuanto más despacio va. */
function electron(
  [x0, y0]: readonly [number, number],
  angle: number,
  mev: number,
  field: number,
  random: () => number,
): Track {
  const points: [number, number][] = [[x0, y0]];
  let [x, y, way, energy] = [x0, y0, angle, mev];
  while (isInside(x, y) && energy > 0.015 && points.length < 400) {
    // MeV/c; el radio en m es p / (0,3 · B) con p en GeV/c.
    const momentum = Math.sqrt(energy ** 2 + 2 * energy * 0.511);
    const radius = momentum / 1000 / (0.3 * Math.max(field, 1e-9));
    const beta = momentum / (energy + 0.511);
    const kick = (13.6 / (beta * momentum)) * Math.sqrt((STEP * AIR) / 36.6);
    way += STEP / (radius * 100) + (random() + random() + random() - 1.5) * 2 * kick;
    x += Math.cos(way) * STEP;
    y += Math.sin(way) * STEP;
    energy -= (2 / beta ** 2) * AIR * STEP;
    points.push([x, y]);
  }
  // Los lentos dejan más gotas.
  return { ray: 'beta', points, drops: 5 + 9 * Math.min(1, 0.15 / mev), wide: 0.05 };
}

/** Un rastro de lo que sale de la fuente, ya pasado el blindaje. Null si no deja ninguno. */
export function trackOf(
  { ray, energy }: Source,
  shield: Shield,
  field: number,
  random: () => number,
): Track | null {
  const [x, y] = CHAMBER_CM.source;
  const angle = (random() - 0.5) * 2.2;
  if (ray === 'alpha') {
    // En todas las direcciones, con la misma energía: todas igual de largas, salvo unos milímetros.
    const long = alphaRange(energy) * (1 + (random() - 0.5) * 0.03);
    const stopped = shield.grams >= alphaGrams(energy);
    const reach = stopped
      ? Math.min(long, (CHAMBER_CM.shield - x) / Math.max(0.05, Math.cos(angle)))
      : long;
    return {
      ray,
      points: [
        [x, y],
        [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach],
      ],
      drops: 60,
      wide: 0.16,
    };
  }
  if (ray === 'beta') {
    const mev = betaEnergy(energy, random);
    const left = betaRange(mev) - shield.grams;
    if (left <= 0) return null;
    // Lo que le queda: se busca la energía con ese alcance.
    let [low, high] = [0.001, mev];
    for (let i = 0; i < 24; i++) {
      const middle = (low + high) / 2;
      if (betaRange(middle) < left) low = middle;
      else high = middle;
    }
    const start: [number, number] =
      shield.grams > 0
        ? [CHAMBER_CM.shield + 0.6, y + Math.tan(angle) * (CHAMBER_CM.shield - x)]
        : [x, y];
    return electron(start, angle, low, field, random);
  }
  if (ray === 'gamma') {
    // Arranca un electrón de un átomo cualquiera del gas, lejos de la fuente.
    const at: [number, number] = [
      CHAMBER_CM.shield + 2 + random() * (CHAMBER_CM.wide - 10),
      random() * CHAMBER_CM.deep,
    ];
    return electron(at, angle + (random() - 0.5), 0.1 + random() * 0.9, field, random);
  }
  return null;
}

/** Lo que pasa siempre, sin fuente: casi todo muones, y alguna alfa del radón. */
export function strayTrack(field: number, random: () => number): Track {
  const { wide, deep } = CHAMBER_CM;
  if (random() < 0.3) {
    const [x, y, angle] = [random() * wide, random() * deep, random() * Math.PI * 2];
    const long = alphaRange(5.49 + random() * 2.2);
    return {
      ray: 'alpha',
      points: [
        [x, y],
        [x + Math.cos(angle) * long, y + Math.sin(angle) * long],
      ],
      drops: 60,
      wide: 0.16,
    };
  }
  if (random() < 0.45)
    return electron([0, random() * deep], (random() - 0.5) * 2, 0.2 + random(), field, random);
  // Un muón la cruza de lado a lado: va tan deprisa que ni el imán lo tuerce.
  const [from, to] = [random() * wide, random() * wide];
  return {
    ray: 'muon',
    points: [
      [from, 0],
      [to, deep],
    ],
    drops: 7,
    wide: 0.05,
  };
}
