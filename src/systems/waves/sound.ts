import { subtract, type Vec3 } from '@/core/math';

/** Pa que apenas se oyen: de ahí salen los decibelios. */
const HEARING = 2e-5;
/** m a los que ya no crece más: nadie mete el oído dentro del altavoz. */
const CLOSEST = 0.04;

/** m/s del sonido en el aire a esos °C. */
export const soundSpeed = (celsius: number): number =>
  331.3 * Math.sqrt(Math.max(0, 1 + celsius / 273.15));

/** Decibelios de una presión de pico, en Pa. */
export const decibels = (peak: number): number =>
  peak <= 0 ? 0 : Math.max(0, 20 * Math.log10(peak / Math.SQRT2 / HEARING));

/** Algo que suena con un tono puro. */
export interface Tone {
  readonly id: string;
  readonly position: Vec3;
  readonly velocity: Vec3;
  /** Hz */
  readonly frequency: number;
  /** Pa de pico a un metro. */
  readonly strength: number;
  /** Radianes por los que va ahora. */
  readonly phase: number;
}

/** Cómo llega un tono a un sitio. */
export interface Heard {
  readonly id: string;
  /** Hz: con lo que cambian al acercarse o alejarse (Doppler). */
  readonly frequency: number;
  /** Pa de pico, y los radianes por los que llega. */
  readonly peak: number;
  readonly phase: number;
  /** Pa a un metro de quien lo da. */
  readonly strength: number;
}

/** Lo que llega de cada tono a un punto que se mueve. No rebota en las paredes. */
export function hear(
  tones: readonly Tone[],
  point: Vec3,
  velocity: Vec3,
  speed: number,
): readonly Heard[] {
  return tones.map(({ id, position, velocity: own, frequency, strength, phase }) => {
    const path = subtract(point, position);
    const away = Math.max(Math.hypot(...path), 1e-6);
    // Lo deprisa que se aleja cada uno por la recta que los une.
    const along = (v: Vec3) => (v[0] * path[0] + v[1] * path[1] + v[2] * path[2]) / away;
    const limit = speed * 0.95;
    const listener = Math.min(limit, along(velocity));
    const source = Math.min(limit, along(own));
    return {
      id,
      frequency: (frequency * (speed - listener)) / (speed - source),
      strength,
      peak: strength / Math.max(away, CLOSEST),
      phase: phase - (2 * Math.PI * frequency * away) / speed,
    };
  });
}

/** Pa de pico de todos juntos en este momento: se refuerzan o se anulan según cómo lleguen. */
export function together(heard: readonly Heard[]): number {
  const sum = (part: (phase: number) => number) =>
    heard.reduce((total, { peak, phase }) => total + peak * part(phase), 0);
  return Math.hypot(sum(Math.cos), sum(Math.sin));
}

/**
 * Los que suenan a la vez con la misma nota se juntan en uno: dos altavoces iguales se anulan en
 * unos sitios y se refuerzan en otros. Los que difieren se dejan aparte, y sus pulsos se oyen solos.
 */
export function mix(heard: readonly Heard[]): readonly Heard[] {
  const groups: Heard[][] = [];
  for (const tone of heard) {
    const group = groups.find(([first]) => Math.abs(first!.frequency - tone.frequency) < 0.05);
    if (group) group.push(tone);
    else groups.push([tone]);
  }
  return groups.map((group) => ({ ...group[0]!, peak: together(group) }));
}
