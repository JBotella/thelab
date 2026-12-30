/** Puntos cardinales del laboratorio: el norte es −Z, y el este, +X. Los rumbos van en grados, como en una brújula. */

/** Lugar del suelo, en m. */
export interface Spot {
  readonly x: number;
  readonly z: number;
}

const DEG = 180 / Math.PI;
const turn = (degrees: number) => ((degrees % 360) + 360) % 360;

/** Rumbo de quien va hacia ahí. */
export const headingOf = (x: number, z: number) => turn(Math.atan2(x, -z) * DEG);
export const headingTo = (from: Spot, to: Spot) => headingOf(to.x - from.x, to.z - from.z);
/** Cuánto hay que girar, de -180 a 180; positivo a la derecha. */
export const turnTo = (heading: number, wanted: number) => turn(wanted - heading + 180) - 180;

const NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'] as const;
export const cardinalOf = (heading: number) => NAMES[Math.round(turn(heading) / 45) % 8]!;

/** «delante», «detrás, a la izquierda»… */
export function sideOf(degrees: number): string {
  const [size, side] = [Math.abs(degrees), degrees > 0 ? 'a la derecha' : 'a la izquierda'];
  if (size < 20) return 'delante';
  if (size < 70) return `delante, ${side}`;
  if (size < 110) return side;
  return size < 160 ? `detrás, ${side}` : 'detrás';
}

export const metres = (away: number) =>
  away < 1000
    ? `${Math.round(away / 10) * 10} m`
    : `${(away / 1000).toLocaleString('es', { maximumFractionDigits: 1 })} km`;
