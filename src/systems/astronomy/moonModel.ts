/** Días de la Tierra alrededor del Sol, de la Luna alrededor de la Tierra y de sus nodos. */
const YEAR = 365.2564;
const MONTH = 27.321_66;
const NODES = 6793.5;
/** Grados que se inclina la órbita de la Luna. */
export const TILT = 5.145;
/** Grados por encima o por debajo de los que ya no hay eclipse, de Sol y de Luna. */
const SUN_LIMIT = 1.4;
const MOON_LIMIT = 0.95;
/** Grados que falta o sobra para estar en fila. */
const IN_LINE = 6.5;

const turn = (degrees: number) => ((degrees % 360) + 360) % 360;

export interface MoonState {
  /** Grados de la Tierra alrededor del Sol, y de la Luna alrededor de la Tierra desde la misma recta. */
  readonly earth: number;
  readonly moon: number;
  /** 0, nueva; 180, llena. */
  readonly phase: number;
  /** Grados por encima del plano de la Tierra. */
  readonly height: number;
  /** Parte iluminada que se ve, de 0 a 1. */
  readonly lit: number;
  readonly eclipse: 'sun' | 'moon' | null;
}

/** Con órbitas circulares: no da las fechas de verdad, pero sí cada cuánto pasan. */
export function moonAt(day: number, tilt = TILT): MoonState {
  const earth = turn((day / YEAR) * 360);
  // Vista desde la Tierra, el Sol queda al otro lado.
  const sun = turn(earth + 180);
  const moon = turn(sun + 15 + (day / MONTH - day / YEAR) * 360);
  const node = turn(100 - (day / NODES) * 360);
  const phase = turn(moon - sun);
  const height =
    (Math.asin(Math.sin((tilt * Math.PI) / 180) * Math.sin(((moon - node) * Math.PI) / 180)) *
      180) /
    Math.PI;
  const offNew = Math.min(phase, 360 - phase);
  const offFull = Math.abs(phase - 180);
  const eclipse =
    offNew < IN_LINE && Math.abs(height) < SUN_LIMIT
      ? 'sun'
      : offFull < IN_LINE && Math.abs(height) < MOON_LIMIT
        ? 'moon'
        : null;
  return { earth, moon, phase, height, lit: (1 - Math.cos((phase * Math.PI) / 180)) / 2, eclipse };
}

/** El día del centro del siguiente eclipse. */
export function nextEclipse(
  after: number,
  tilt = TILT,
): { readonly day: number; readonly kind: 'sun' | 'moon' } {
  const step = 0.05;
  for (let day = after; day < after + 800; day += step) {
    const kind = moonAt(day, tilt).eclipse;
    if (!kind) continue;
    // Del primer momento al mejor alineado.
    const off = (at: number) => {
      const { phase } = moonAt(at, tilt);
      return kind === 'sun' ? Math.min(phase, 360 - phase) : Math.abs(phase - 180);
    };
    while (off(day + step) < off(day)) day += step;
    return { day, kind };
  }
  return { day: after + 800, kind: 'sun' };
}
