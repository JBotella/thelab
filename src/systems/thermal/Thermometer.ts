import { add, cross, dampFactor, rotationBetween, rotate, scale, type Vec3 } from '@/core/math';
import type { MeterModel } from '@/entities/types';

const KELVIN = 273.15;
/** Medidas que guarda la gráfica antes de quedarse con una de cada dos. */
const CAPACITY = 240;
/** s entre dos medidas de la gráfica, al empezar. */
const EVERY = 0.5;
/** s que tarda en contestar uno de infrarrojos. */
const QUICK = 0.25;
/** Veces más que tarda una sonda en notar un sólido, que la toca por un punto, y el aire. */
const SLOWER = { liquid: 1, solid: 2, air: 8 } as const;

export type Medium = keyof typeof SLOWER;

/** Lo medido desde el principio del experimento, dure lo que dure. */
export interface MeterLog {
  /** s entre dos medidas. */
  readonly every: number;
  /** °C; null si se salía de la escala. */
  readonly samples: readonly (number | null)[];
}

export interface MeterReading {
  /** °C que marca; null si no puede medir. */
  readonly celsius: number | null;
  /** Por qué no mide: fuera de escala o apagado. */
  readonly problem: 'range' | 'off' | null;
  /** Lo que mide: el nombre de la pieza, o «Aire». */
  readonly target: string;
  /** Punto en el que mide. */
  readonly point: Vec3 | null;
  /** m de ancho del círculo del que hace la media; null en una sonda. */
  readonly circle: number | null;
  readonly max: number | null;
  readonly min: number | null;
  readonly log: MeterLog;
}

/** Lo que tiene delante en un instante. */
export interface Exposure {
  /** °C de verdad de cada trozo que ve, y lo que irradia. */
  readonly patches: readonly { readonly celsius: number; readonly emissivity: number }[];
  readonly target: string;
  readonly point: Vec3 | null;
  readonly circle?: number;
  readonly medium?: Medium;
}

/**
 * °C que marca un termómetro de infrarrojos: no ve la temperatura sino la radiación, la del objeto
 * y la del laboratorio que se refleja en él, y supone que irradia `assumed`.
 */
export function infraredReading(
  patches: Exposure['patches'],
  assumed: number,
  ambient: number,
): number {
  const room = (ambient + KELVIN) ** 4;
  const seen =
    patches.reduce(
      (sum, { celsius, emissivity }) =>
        sum + emissivity * (celsius + KELVIN) ** 4 + (1 - emissivity) * room,
      0,
    ) / patches.length;
  return Math.max(0, (seen - (1 - assumed) * room) / assumed) ** 0.25 - KELVIN;
}

/** Direcciones de un cono, una por el centro y dos anillos, que cubren trozos parecidos. */
export function coneOf(direction: Vec3, spread: number): Vec3[] {
  const turn = rotationBetween([0, 0, 1], direction);
  const side = rotate(turn, [1, 0, 0]);
  const up = cross(direction, side);
  const ways: Vec3[] = [direction];
  for (const [count, share] of [
    [6, 0.5],
    [12, 0.87],
  ] as const) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * 2 * Math.PI;
      const off = add(
        scale(side, Math.cos(angle) * spread * share),
        scale(up, Math.sin(angle) * spread * share),
      );
      const way = add(direction, off);
      ways.push(scale(way, 1 / Math.hypot(...way)));
    }
  }
  return ways;
}

/** Un termómetro, con su retraso, su escala y su memoria. */
export class Thermometer {
  private shown: number | null = null;
  private last: MeterReading | null = null;
  private samples: (number | null)[] = [];
  private every = EVERY;
  private wait = 0;
  private max: number | null = null;
  private min: number | null = null;

  constructor(public model: MeterModel) {}

  get reading(): MeterReading | null {
    return this.last;
  }

  /** Empieza otra gráfica. Lo que marca no cambia. */
  clear(): void {
    this.samples = [];
    this.every = EVERY;
    this.wait = 0;
    this.max = null;
    this.min = null;
  }

  /** `exposure`: null si está apagado. */
  step(dt: number, exposure: Exposure | null, ambient: number): void {
    const { model } = this;
    if (!exposure) {
      this.shown = null;
      this.publish(null, 'off', { patches: [], target: '', point: null });
      return;
    }
    const isProbe = model.kind === 'probe';
    const goal = isProbe
      ? exposure.patches[0]!.celsius
      : infraredReading(exposure.patches, model.emissivity, ambient);
    // Una sonda empieza a la temperatura del laboratorio, y lo que marca es la suya propia.
    const from = this.shown ?? (isProbe ? ambient : goal);
    const slow = isProbe ? model.response * SLOWER[exposure.medium ?? 'air'] : QUICK;
    this.shown = from + (goal - from) * dampFactor(1 / slow, dt);
    const [low, high] = model.range;
    const fits = this.shown >= low && this.shown <= high;
    const value = fits ? this.shown : null;
    if (value !== null) {
      this.max = Math.max(this.max ?? value, value);
      this.min = Math.min(this.min ?? value, value);
    }
    this.record(dt, value);
    this.publish(value, fits ? null : 'range', exposure);
  }

  private record(dt: number, value: number | null): void {
    this.wait -= dt;
    if (this.wait > 1e-9) return;
    this.wait += this.every;
    this.samples = [...this.samples, value];
    if (this.samples.length < CAPACITY) return;
    // Se queda con una de cada dos y mide la mitad de seguido: cabe siempre el experimento entero.
    this.samples = this.samples.filter((_, i) => i % 2 === 0);
    this.every *= 2;
  }

  private publish(
    celsius: number | null,
    problem: MeterReading['problem'],
    { target, point, circle }: Exposure,
  ): void {
    const { max, min, every, samples } = this;
    const log = { every, samples };
    this.last = { celsius, problem, target, point, circle: circle ?? null, max, min, log };
  }
}
