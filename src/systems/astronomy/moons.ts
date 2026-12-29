import { JupiterMoons, KM_PER_AU, MakeTime } from 'astronomy-engine';
import { add, cross, dot, scale, type Vec3 } from '@/core/math';

/** Las lunas que se ven por un telescopio. En ejes del año 2000, en m y en rad. */

const RAD = Math.PI / 180;
/** Lo que recorre la luz en un día. */
const LIGHT_DAY = 299_792_458 * 86_400;

interface Looks {
  readonly name: string;
  /** m */
  readonly radius: number;
  readonly color: Vec3;
  /** Magnitud con la que se ve desde aquí. */
  readonly mag: number;
}
export interface MoonSight extends Looks {
  /** m desde el centro de su planeta. */
  readonly from: Vec3;
}

/** Las cuatro lunas que vio Galileo. */
export const GALILEAN = [
  { key: 'io', name: 'Ío', radius: 1.8216e6, color: [1, 0.9, 0.55], mag: 5 },
  { key: 'europa', name: 'Europa', radius: 1.5608e6, color: [1, 0.96, 0.88], mag: 5.3 },
  { key: 'ganymede', name: 'Ganimedes', radius: 2.6341e6, color: [0.85, 0.8, 0.72], mag: 4.6 },
  { key: 'callisto', name: 'Calisto', radius: 2.4103e6, color: [0.62, 0.57, 0.52], mag: 5.7 },
] as const;

/**
 * Órbita en un plano fijo: `pole`, hacia dónde mira; `start`, ° el 1 de enero de 2000 a mediodía desde
 * donde sube por el ecuador de la Tierra; `daily`, ° al día; `near`, ° de su punto más cercano, que
 * avanza `turn` ° al día.
 */
interface Path {
  readonly far: number;
  readonly pole: Vec3;
  readonly start: number;
  readonly daily: number;
  readonly oval: number;
  readonly near: number;
  readonly turn: number;
}

/** Ajustadas a JPL Horizons de 2000 a 2050: se apartan 2° como mucho, y Titán, 0,1°. */
const SATURNIAN: readonly (Looks & Path)[] = [
  {
    name: 'Titán',
    radius: 2.5747e6,
    color: [1, 0.78, 0.45],
    mag: 8.4,
    far: 1.222377e9,
    pole: [0.08817, 0.06645, 0.99389],
    start: 11.121,
    daily: 22.5769841,
    oval: 0.0287,
    near: -153.19,
    turn: 0.0015,
  },
  {
    name: 'Rea',
    radius: 7.638e5,
    color: [0.95, 0.93, 0.9],
    mag: 9.7,
    far: 5.27068e8,
    pole: [0.08663, 0.07186, 0.99365],
    start: 53.086,
    daily: 79.6900741,
    oval: 0.001,
    near: -154.1,
    turn: 0.0015,
  },
  {
    name: 'Tetis',
    radius: 5.311e5,
    color: [0.96, 0.96, 0.96],
    mag: 10.2,
    far: 2.94673e8,
    pole: [0.08554, 0.07313, 0.99365],
    start: -170.884,
    daily: 190.6979891,
    oval: 0,
    near: 0,
    turn: 0,
  },
  {
    name: 'Dione',
    radius: 5.614e5,
    color: [0.95, 0.95, 0.95],
    mag: 10.4,
    far: 3.77416e8,
    pole: [0.08555, 0.07309, 0.99365],
    start: 176.993,
    daily: 131.5349776,
    oval: 0.0022,
    near: -147.59,
    turn: 0.0845,
  },
  {
    name: 'Jápeto',
    radius: 7.345e5,
    color: [0.85, 0.8, 0.72],
    mag: 11.05,
    far: 3.562325e9,
    pole: [0.19285, -0.17871, 0.96482],
    start: 172.446,
    daily: 4.5379505,
    oval: 0.0284,
    near: -38.41,
    turn: 0.0005,
  },
  {
    name: 'Encélado',
    radius: 2.521e5,
    color: [1, 1, 1],
    mag: 11.7,
    far: 2.38039e8,
    pole: [0.08551, 0.07321, 0.99364],
    start: -177.698,
    daily: 262.73199,
    oval: 0,
    near: 0,
    turn: 0,
  },
];
/** Magnitudes que gana o pierde Jápeto: tiene una cara como la nieve y otra como el carbón. */
const TWO_FACED = 0.85;

const unit = (v: Vec3): Vec3 => scale(v, 1 / Math.hypot(...v));

function along({ far, pole, start, daily, oval, near, turn }: Path, days: number): Vec3 {
  const mean = start + daily * days;
  const anomaly = (mean - turn * days - near) * RAD;
  const angle = mean * RAD + 2 * oval * Math.sin(anomaly);
  const normal = unit(pole);
  const node = unit(cross([0, 0, 1], normal));
  const ahead = cross(normal, node);
  return scale(
    add(scale(node, Math.cos(angle)), scale(ahead, Math.sin(angle))),
    far * (1 - oval * Math.cos(anomaly)),
  );
}

/** Las lunas de un planeta, como eran cuando salió la luz. `way`: hacia él, y a cuántos m está. */
export function moonsOf(planet: string, days: number, distance: number, way: Vec3): MoonSight[] {
  const then = days - distance / LIGHT_DAY;
  if (planet === 'Júpiter') {
    const moons = JupiterMoons(MakeTime(then));
    return GALILEAN.map(({ key, ...looks }) => {
      const { x, y, z } = moons[key];
      return { ...looks, from: scale([x, y, z], KM_PER_AU * 1000) };
    });
  }
  if (planet !== 'Saturno') return [];
  const { tt } = MakeTime(then);
  const east = unit(cross([0, 0, 1], way));
  return SATURNIAN.map(({ name, radius, color, mag, ...path }) => {
    const from = along(path, tt);
    // Al oeste de Saturno enseña la cara clara; al este, la oscura.
    const side = name === 'Jápeto' ? (TWO_FACED * dot(from, east)) / path.far : 0;
    return { name, radius, color, mag: mag + side, from };
  });
}

/** Cuántas lunas se dibujan de cada planeta. */
export const MOON_COUNT: Readonly<Record<string, number>> = {
  Júpiter: GALILEAN.length,
  Saturno: SATURNIAN.length,
};
