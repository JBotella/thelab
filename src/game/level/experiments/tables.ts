import { UPPER_FLOOR } from '../dimensions';

export interface TableSpot {
  readonly id: string;
  readonly title: string;
  readonly x: number;
  readonly z: number;
  readonly floor: number;
  readonly length: number;
}

/** Mesas con experimentos. Las cuatro de arriba, en fila en la segunda planta. */
export const TABLES = {
  measure: { id: 'medida', title: 'MEDIR', x: 10.6, z: -12.9, floor: 0, length: 4.6 },
  magnetism: { id: 'iman', title: 'MAGNETISMO', x: -3, z: -12.4, floor: UPPER_FLOOR, length: 4.2 },
  gases: { id: 'gases', title: 'GASES', x: 2, z: -12.4, floor: 0, length: 3 },
  waves: { id: 'ondas', title: 'ONDAS Y SONIDO', x: 4, z: -12.4, floor: UPPER_FLOOR, length: 4.2 },
  separation: {
    id: 'mezclas',
    title: 'PILAS Y CRISTALES',
    x: -6.6,
    z: -12.4,
    floor: 0,
    length: 4.2,
  },
} as const satisfies Record<string, TableSpot>;
