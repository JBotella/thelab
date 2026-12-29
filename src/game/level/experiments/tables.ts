import { quatFromEuler, rotate, type Vec3 } from '@/core/math';
import {
  BASEMENT,
  BUILDING,
  CHEMISTRY,
  ELECTRONICS,
  HALF_D,
  PHYSICS,
  UPPER_FLOOR,
  type SideRoom,
} from '../dimensions';
import { northSpot } from '../walls';

export interface TableSpot {
  readonly id: string;
  readonly title: string;
  readonly x: number;
  readonly z: number;
  /** Hacia dónde mira: 0, al sur; −90°, al oeste; 180°, al norte. */
  readonly yaw: number;
  readonly floor: number;
  readonly length: number;
}

/** m de la pared al centro de una mesa pegada a ella. */
const OUT = 0.87;
/** Las de la segunda planta: pegadas a la pared del fondo, cada una centrada entre dos ventanas. */
const UPSTAIRS = { z: BUILDING.north + OUT, yaw: 0, floor: UPPER_FLOOR, length: 4 } as const;
/** En las salas, contra la pared este: la mesa de en medio es para lo que quiera el jugador. */
const againstEast = ({ x }: SideRoom) => ({ x: x[1] - OUT, yaw: -Math.PI / 2, floor: 0 });

/** Mesas con experimentos, todas contra una pared. */
export const TABLES = {
  measure: { id: 'medida', title: 'MEDIR', ...againstEast(PHYSICS), z: -12.8, length: 4.6 },
  magnetism: { id: 'iman', title: 'MAGNETISMO', x: northSpot(-1.5), ...UPSTAIRS },
  gases: { id: 'gases', title: 'GASES', ...againstEast(CHEMISTRY), z: -12, length: 3 },
  waves: { id: 'ondas', title: 'ONDAS Y SONIDO', x: northSpot(-0.5), ...UPSTAIRS },
  separation: {
    id: 'mezclas',
    title: 'PILAS Y CRISTALES',
    // En la pared de la puerta, a su lado.
    x: -9.65,
    z: ELECTRONICS.z[1] - OUT,
    yaw: Math.PI,
    floor: 0,
    length: 4.2,
  },
  ground: {
    id: 'tierra',
    title: 'MATERIALES Y TERREMOTOS',
    // Entre dos pilares.
    x: 6,
    z: OUT - HALF_D,
    yaw: 0,
    floor: 0,
    length: 3,
  },
  biology: { id: 'vida', title: 'BIOLOGÍA', x: northSpot(0.5), ...UPSTAIRS },
  quantum: { id: 'cuantos', title: 'FÍSICA MODERNA', x: northSpot(1.5), ...UPSTAIRS },
  shooting: {
    id: 'tiro',
    title: 'BALÍSTICA',
    x: 1,
    z: BASEMENT.z[1] - OUT,
    yaw: Math.PI,
    floor: BASEMENT.floor,
    length: 12,
  },
  fireproof: {
    id: 'fuego',
    title: 'FUEGO Y EXPLOSIONES',
    x: 8.7,
    z: BASEMENT.z[0] + OUT,
    yaw: 0,
    floor: BASEMENT.floor,
    length: 4,
  },
} as const satisfies Record<string, TableSpot>;

/** De las medidas de una mesa a las del laboratorio: a lo largo, altura desde el suelo y hacia quien mira. */
export function onTable({ x, z, floor, yaw }: TableSpot, [along, y, out]: Vec3): Vec3 {
  const [dx, , dz] = rotate(quatFromEuler(0, yaw, 0), [along, 0, out]);
  return [x + dx, floor + y, z + dz];
}

/** Las mesas de la segunda planta, de izquierda a derecha. */
export const UPSTAIRS_TABLES: readonly TableSpot[] = Object.values<TableSpot>(TABLES)
  .filter(({ floor }) => floor === UPPER_FLOOR)
  .sort((a, b) => a.x - b.x);

/** Las del sótano. */
export const BASEMENT_TABLES: readonly TableSpot[] = Object.values<TableSpot>(TABLES).filter(
  ({ floor }) => floor === BASEMENT.floor,
);
