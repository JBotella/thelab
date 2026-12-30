import { dot, scale, subtract, type Vec3 } from '@/core/math';

/** m/s a los que va el sonido por el aire a esos °C. */
export const soundSpeed = (celsius: number) =>
  331.3 * Math.sqrt(Math.max(1, celsius + 273.15) / 273.15);

/** Mach por debajo del que se da por vuelto a este lado de la barrera. */
const STEADY = 0.97;
const RISES = 0.8;
const PEAK = 1.05;
const MOST = 1.2;

/** Cuántas veces frena más el aire que a poca velocidad: sube de golpe al llegar a Mach 1. */
export function machDrag(mach: number): number {
  if (mach <= RISES) return 1;
  if (mach >= PEAK) return 1 + (MOST * PEAK) / mach;
  const t = (mach - RISES) / (PEAK - RISES);
  return 1 + MOST * t * t * (3 - 2 * t);
}

/** Cuánta niebla se ve, de 0 a 1: solo al rondar Mach 1, donde el aire se enfría de golpe. */
export const vaporAt = (mach: number) =>
  mach < 1 ? Math.max(0, 1 - (1 - mach) / 0.07) ** 2 : Math.max(0, 1 - (mach - 1) / 0.16) ** 2;

const ramp = (value: number, from: number, to: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Lo que tiembla quien va dentro, de 0 a 1: cerca de Mach 1 el aire se despega a tirones. */
export const buffetAt = (mach: number) => ramp(mach, 0.8, 0.98) * (1 - 0.92 * ramp(mach, 1, 1.12));

/** Lo que ruge el aire alrededor de quien va dentro, de 0 a 1. */
export const airRoar = (mach: number) => 0.6 * Math.min(1, mach) ** 2 + 0.4 * buffetAt(mach);

/** Parte que deja de oír de lo que lleva detrás: pasado Mach 1, ese sonido ya no lo alcanza. */
export const leftBehind = (mach: number) => ramp(mach, 0.99, 1.03);

/** Radianes entre la marcha y la onda de choque: más cerrada cuanto más deprisa. */
export const machAngle = (mach: number) => Math.asin(Math.min(1, 1 / mach));

export interface Mover {
  readonly id: string;
  readonly position: Vec3;
  /** m/s */
  readonly velocity: Vec3;
  /** m del centro a su punta. */
  readonly reach: number;
}

export interface Boom {
  /** m desde los que se oye. */
  readonly away: number;
}

/**
 * El estampido lo lleva la onda, no el momento de pasar de Mach 1: a quien está delante le llega
 * cuando el cono lo alcanza, y a quien se ha quedado detrás, cuando el sonido vuelve hasta él. Quien
 * va dentro no lo oye: la onda viaja con él y nunca le pasa por encima.
 */
export class SonicBooms {
  private readonly heard = new Map<string, boolean>();
  /** Los de algo que ya ha frenado: la onda sigue sola hasta llegar. */
  private coming: { left: number; away: number }[] = [];

  /** `broke`: los que acaban de pasar de Mach 1. */
  step(
    dt: number,
    movers: readonly Mover[],
    ear: Vec3,
    sound: number,
  ): { booms: Boom[]; broke: string[] } {
    const booms: Boom[] = [];
    const broke: string[] = [];
    for (const wave of this.coming) wave.left -= dt;
    for (const { left, away } of this.coming) if (left <= 0) booms.push({ away });
    this.coming = this.coming.filter(({ left }) => left > 0);

    const present = new Set<string>();
    for (const { id, position, velocity, reach } of movers) {
      present.add(id);
      const speed = Math.hypot(...velocity);
      const mach = speed / sound;
      const before = this.heard.get(id);
      const to = subtract(ear, position);
      const away = Math.hypot(...to);
      // Rondando Mach 1 no se cuenta una vez tras otra.
      if (mach <= 1 && mach > STEADY && before !== undefined) continue;
      if (mach <= 1) {
        // Iba por delante de su ruido, y ahora este lo adelanta.
        if (before === false) this.coming.push({ left: away / sound, away });
        this.heard.delete(id);
        continue;
      }
      const behind = -dot(to, scale(velocity, 1 / speed));
      const aside = Math.sqrt(Math.max(0, away ** 2 - behind ** 2));
      const isReached = away < reach * 2 || behind >= aside * Math.sqrt(mach ** 2 - 1);
      if (before === undefined) {
        broke.push(id);
        if (isReached && away >= reach * 2) this.coming.push({ left: away / sound, away });
      } else if (!before && isReached && away >= reach * 2) booms.push({ away: aside });
      this.heard.set(id, before === true || isReached);
    }
    for (const id of this.heard.keys()) if (!present.has(id)) this.heard.delete(id);
    return { booms, broke };
  }
}
