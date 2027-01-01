/** En UA, años y masas del Sol: así G·M de una estrella como el Sol es 4π². */
const SUN = 4 * Math.PI ** 2;
/** km/s que es una UA por año. */
export const KMS = 4.740_47;

export interface Flyer {
  readonly x: number;
  readonly z: number;
  readonly vx: number;
  readonly vz: number;
}
/** Un paso bajo la atracción de una estrella en el origen. Conserva la energía (Verlet). */
export function fall(one: Flyer, mass: number, dt: number): Flyer {
  const pull = (x: number, z: number) => {
    const share = (-SUN * mass) / Math.hypot(x, z) ** 3;
    return [x * share, z * share] as const;
  };
  const [ax, az] = pull(one.x, one.z);
  const [vx, vz] = [one.vx + (ax * dt) / 2, one.vz + (az * dt) / 2];
  const [x, z] = [one.x + vx * dt, one.z + vz * dt];
  const [bx, bz] = pull(x, z);
  return { x, z, vx: vx + (bx * dt) / 2, vz: vz + (bz * dt) / 2 };
}

export interface Path {
  /** UA del punto más cercano, del más lejano y del semieje; Infinity si se escapa. */
  readonly near: number;
  readonly far: number;
  readonly axis: number;
  /** Años de una vuelta. */
  readonly period: number;
}
/** La órbita que sale al lanzar algo de lado, a `start` UA y a esos km/s. */
export function pathOf(start: number, speed: number, mass: number): Path {
  const v = speed / KMS;
  const axis = 1 / (2 / start - v ** 2 / (SUN * mass));
  if (axis <= 0) return { near: start, far: Infinity, axis: Infinity, period: Infinity };
  const other = 2 * axis - start;
  return {
    near: Math.min(start, other),
    far: Math.max(start, other),
    axis,
    period: Math.sqrt(axis ** 3 / mass),
  };
}
/** km/s para dar vueltas en círculo, y para no volver. */
export const circleSpeed = (start: number, mass: number): number =>
  Math.sqrt((SUN * mass) / start) * KMS;
export const escapeSpeed = (start: number, mass: number): number =>
  Math.SQRT2 * circleSpeed(start, mass);
