/** Partículas que se aceleran: su carga, en cargas del electrón, y su masa en MeV. */
export interface Projectile {
  readonly name: string;
  readonly charge: number;
  readonly mass: number;
}
export const PROJECTILES: readonly Projectile[] = [
  { name: 'Protones', charge: 1, mass: 938.272 },
  { name: 'Deuterones', charge: 1, mass: 1875.613 },
  { name: 'Partículas alfa', charge: 2, mass: 3727.379 },
];
/** MeV/c que da 1 T a 1 m de radio, por unidad de carga. */
const STIFF = 299.792458;
const LIGHT = 299_792_458;
/** Medias vueltas que se siguen, como mucho. */
const MOST = 1200;

export interface CyclotronSetup {
  readonly projectile: Projectile;
  /** T, y MV entre las dos mitades. */
  readonly field: number;
  readonly volts: number;
  /** m de radio en el que salen. */
  readonly radius: number;
  /** Lo que se aparta la frecuencia de la que toca: 0,01 es un 1 % más. */
  readonly detune: number;
}
export interface Lap {
  /** Medias vueltas dadas, MeV, y m de radio. */
  readonly half: number;
  readonly energy: number;
  readonly radius: number;
}
export interface Flight {
  readonly laps: readonly Lap[];
  /** Ha llegado al borde, y sale. */
  readonly escapes: boolean;
  /** s que tarda de verdad. */
  readonly lasts: number;
}

/** Hz a los que da vueltas despacio, sin contar lo que pesa de más al ir deprisa. */
export const cyclotronFrequency = ({ charge, mass }: Projectile, field: number): number =>
  ((charge * field * STIFF) / mass) * (LIGHT / (2 * Math.PI));
/** m de radio con esa energía. */
export const gyroRadius = ({ charge, mass }: Projectile, field: number, energy: number): number =>
  Math.sqrt(energy * (energy + 2 * mass)) / (charge * field * STIFF);
/** Parte de la velocidad de la luz. */
export const speedOf = ({ mass }: Projectile, energy: number): number =>
  Math.sqrt(energy * (energy + 2 * mass)) / (energy + mass);

/**
 * Sigue una partícula media vuelta a media vuelta. En cada paso entre las dos mitades gana lo que el
 * voltaje valga en ese momento: si no llega a tiempo, gana menos, y luego pierde.
 */
export function accelerate(setup: CyclotronSetup): Flight {
  const { projectile, field, volts, radius, detune } = setup;
  const { charge, mass } = projectile;
  const proper = cyclotronFrequency(projectile, field);
  const laps: Lap[] = [];
  let [energy, phase, time] = [0, 0, 0];
  for (let half = 0; half < MOST; half++) {
    energy += charge * volts * Math.cos(phase);
    if (energy <= 0) break;
    const now = gyroRadius(projectile, field, energy);
    laps.push({ half, energy, radius: now });
    // Solo hay salida por un lado: si llegan al borde por el otro, dan media vuelta más.
    if (now >= radius && half % 2 === 0) return { laps, escapes: true, lasts: time };
    // Cuanto más deprisa va, más le cuesta girar: cada vuelta tarda un poco más.
    const turning = proper / (1 + energy / mass);
    phase += Math.PI * ((proper * (1 + detune)) / turning - 1);
    time += 0.5 / turning;
  }
  return { laps, escapes: false, lasts: time };
}

/** El camino, en m, con las dos mitades a los lados de la recta x = 0: cada media vuelta, un arco. */
export function spiral({ laps, escapes }: Flight, steps = 24): (readonly [number, number])[] {
  const points: (readonly [number, number])[] = [];
  let at = 0;
  laps.forEach(({ radius }, i) => {
    const way = i % 2 ? -1 : 1;
    if (i === laps.length - 1 && escapes) return;
    for (let k = i === 0 ? 0 : 1; k <= steps; k++) {
      const angle = (k / steps) * Math.PI;
      points.push([way * radius * Math.sin(angle), at + way * radius * (1 - Math.cos(angle))]);
    }
    at += way * 2 * radius;
  });
  return points;
}
