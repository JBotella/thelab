import type { Lining } from '@/entities/ballistics/data';

const ROOM = 20;
const KELVIN = 273.15;
const STEFAN = 5.67e-8;
const LAYERS = 12;
/** W/(m²·K) del aire por delante, dentro del horno, y por detrás. */
const FRONT = 25;
const BACK = 9;
const EMITS = 0.8;
/** W/(m·K) del carbón que deja la madera: se queda puesto, y protege a lo de detrás. */
const CHAR = 0.14;
/** °C que puede subir la cara de atrás antes de que se dé por fallada (norma UNE-EN 1363). */
export const ALLOWED = 140;

/** °C del horno a los `seconds` s: la curva con la que se ensaya de verdad (ISO 834). */
export const standardFire = (seconds: number): number =>
  ROOM + 345 * Math.log10((8 * Math.max(0, seconds)) / 60 + 1);

const radiates = (hot: number, cold: number) =>
  EMITS * STEFAN * ((hot + KELVIN) ** 4 - (cold + KELVIN) ** 4);

/** Una placa con fuego por un lado: cuánto se calienta el otro. */
export class Slab {
  /** s desde que se encendió. */
  time = 0;
  /** s a los que ha fallado, y por qué; null si aguanta. */
  failed: { readonly at: number; readonly how: 'heat' | 'burns' | 'melts' } | null = null;
  private readonly celsius = Array.from({ length: LAYERS }, () => ROOM);
  private readonly dried = Array.from({ length: LAYERS }, () => 0);
  /** Capas que ya se han quemado o fundido. */
  private gone = 0;

  /** `thickness`: m. */
  constructor(
    private readonly lining: Lining,
    private readonly thickness: number,
  ) {}

  get front(): number {
    return this.celsius[Math.min(this.gone, LAYERS - 1)]!;
  }

  get back(): number {
    return this.celsius[LAYERS - 1]!;
  }

  /** De 0 a 1: lo que ya no está. */
  get lost(): number {
    return this.gone / LAYERS;
  }

  step(seconds: number): void {
    const { conducts, density, heat } = this.lining;
    const slice = this.thickness / LAYERS;
    // Con pasos más largos, el calor daría saltos de una capa a otra.
    const steady = Math.min((0.3 * density * heat * slice) / (conducts / slice + 150), 5);
    const count = Math.max(1, Math.ceil(seconds / steady));
    for (let i = 0; i < count && this.gone < LAYERS; i++) this.advance(seconds / count);
    if (this.gone >= LAYERS) this.time += seconds;
  }

  private advance(dt: number): void {
    const { conducts, density, heat, water, fails } = this.lining;
    const { celsius, gone } = this;
    this.time += dt;
    const slice = this.thickness / LAYERS;
    const fire = standardFire(this.time);
    const flow = celsius.map(() => 0);
    const reaches = FRONT * (fire - celsius[gone]!) + radiates(fire, celsius[gone]!);
    const hotter = Math.max(fire - celsius[gone]!, 1);
    const crust = fails?.how === 'burns' ? (gone * slice) / CHAR : 0;
    flow[gone]! += reaches / (1 + (crust * reaches) / hotter);
    for (let i = gone; i < LAYERS - 1; i++) {
      const passes = (conducts * (celsius[i]! - celsius[i + 1]!)) / slice;
      flow[i]! -= passes;
      flow[i + 1]! += passes;
    }
    const last = LAYERS - 1;
    flow[last]! -= BACK * (celsius[last]! - ROOM) + radiates(celsius[last]!, ROOM);
    for (let i = gone; i < LAYERS; i++) {
      let joules = flow[i]! * dt;
      const wet = water * density * slice - this.dried[i]!;
      // Mientras le queda agua que evaporar, no pasa de 100 °C.
      if (joules > 0 && wet > 0 && celsius[i]! >= 100) {
        const spent = Math.min(joules, wet);
        this.dried[i]! += spent;
        joules -= spent;
      }
      celsius[i]! += joules / (density * heat * slice);
    }
    if (fails && celsius[gone]! >= fails.celsius) {
      this.gone++;
      // Una placa delgada que se funde se cae entera.
      if (fails.how === 'melts' && this.back > fails.celsius * 0.9) this.gone = LAYERS;
    }
    if (this.failed) return;
    if (this.gone >= LAYERS) this.failed = { at: this.time, how: fails!.how };
    else if (this.back > ROOM + ALLOWED) this.failed = { at: this.time, how: 'heat' };
  }
}
