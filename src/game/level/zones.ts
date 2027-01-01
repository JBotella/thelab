import type { Vec3 } from '@/core/math';
import type { LightZone } from '@/entities/simulation';
import {
  ANNEX,
  BASEMENT,
  BUILDING,
  CELLAR,
  CHEMISTRY,
  DOME,
  DOORWAY,
  ELECTRONICS,
  FIELDS,
  HALF_D,
  HALF_W,
  OBSERVATORY,
  PHYSICS,
  ROOM,
  ROOM_HEIGHT,
  STORAGE,
  TUNNEL_HALL,
  WALL,
} from './dimensions';

const ROOMS = [
  ['electronics', ELECTRONICS],
  ['chemistry', CHEMISTRY],
  ['physics', PHYSICS],
  ['storage', STORAGE],
] as const;

/** m por debajo de los que ya es el sótano. */
export const UNDERGROUND = -0.25;

/** En la nave de «Grandes ensayos», contando sus muros. */
export const isInAnnex = ([x, y, z]: Vec3): boolean =>
  x > ANNEX.x[0] - WALL / 2 &&
  x < ANNEX.x[1] + WALL / 2 &&
  z > ANNEX.z[0] - WALL / 2 &&
  z < ANNEX.z[1] + WALL / 2 &&
  y < ANNEX.height + 0.15;

/** En Astronomía. */
export function isInObservatory([x, y, z]: Vec3): boolean {
  const half = WALL / 2;
  const { x: across, z: along, height } = OBSERVATORY;
  const isAcross = x > across[0] - half && x < across[1] + half;
  return isAcross && z > along[0] - half && z < along[1] + half && y < height + half;
}

/** En la nave del túnel de viento. */
export function isInTunnelHall([x, y, z]: Vec3): boolean {
  const half = WALL / 2;
  const { x: across, z: along, height } = TUNNEL_HALL;
  const isAcross = x > across[0] - half && x < across[1] + half;
  return isAcross && z > along[0] - half && z < along[1] + half && y < height + half;
}

/**
 * En qué nave de fuera está un punto, y en qué sala: 0, en ninguna; 1, en «Grandes ensayos»; 2, en la
 * sala central de «Campos y partículas»; de 3 a 6, en las de sus alas; 7, en Astronomía; 8, en la del túnel de viento. La luz no pasa de una a otra.
 */
export function outbuildingAt([x, y, z]: Vec3): number {
  if (isInAnnex([x, y, z])) return 1;
  const half = WALL / 2;
  if (isInObservatory([x, y, z])) return 7;
  if (isInTunnelHall([x, y, z])) return 8;
  const { x: across, z: along, hall, split, height, low } = FIELDS;
  if (z < along[0] - half || z > along[1] + half || y > height + half) return 0;
  if (x > hall[0] - half && x < hall[1] + half) return 2;
  if (x < across[0] - half || x > across[1] + half || y > low + half) return 0;
  return 3 + (x > hall[1] ? 2 : 0) + (z > split ? 1 : 0);
}

const isDark = (building: number) => building === 3 || building === 4;

/** En qué zona está un punto. Lo que no está bajo techo es el patio. */
export function zoneAt([x, y, z]: Vec3): LightZone {
  const above = Math.max(0, y - DOME.spring);
  if (Math.hypot(x - DOME.x, z - DOME.z, above) < DOME.radius + DOME.wall / 2) return 'dome';
  if (y < UNDERGROUND) return 'basement';
  const building = outbuildingAt([x, y, z]);
  if (building === 7) return 'observatory';
  if (building === 8) return 'tunnel';
  if (building > 0) return building === 1 ? 'annex' : isDark(building) ? 'darkrooms' : 'fields';
  const isInside =
    x > BUILDING.west - WALL &&
    x < BUILDING.east + WALL &&
    z > BUILDING.north - WALL &&
    z < BUILDING.south + WALL &&
    y < ROOM.height;
  if (!isInside) return 'yard';
  if (x < HALF_W && z > -HALF_D) return 'hall';
  if (y >= ROOM_HEIGHT) return 'upper';
  const room = ROOMS.find(
    ([, { x: across, z: along }]) =>
      x > across[0] - WALL && x < across[1] + WALL && z > along[0] - WALL && z < along[1] + WALL,
  );
  return room?.[0] ?? 'hall';
}

/** Altura del suelo sobre el que se está, o al que hay que sacar lo que se ha hundido. */
export function floorUnder([x, y, z]: Vec3): number {
  const { floor, ceiling } = BASEMENT;
  const isBelow = [BASEMENT, CELLAR].some(
    ({ x: across, z: along }) =>
      x > across[0] && x < across[1] && z > along[0] - WALL && z < along[1],
  );
  return isBelow && y < ceiling ? floor : 0;
}

/** z hasta la que llega con toda su fuerza el viento que entra por la persiana. */
const REACH = 0;

/**
 * Qué parte del viento de fuera llega a un punto, de 0 a 1. Bajo techo solo corre delante de la
 * persiana, por debajo de lo que esté abierta, y se va perdiendo hacia el fondo.
 */
export function windShare(point: Vec3, doorLift: number): number {
  const zone = zoneAt(point);
  if (zone === 'yard') return 1;
  const [x, y, z] = point;
  if (zone !== 'hall' || Math.abs(x - DOORWAY.x) > DOORWAY.width / 2 || y > doorLift) return 0;
  return z >= REACH ? 1 : Math.max(0, (z + HALF_D) / (REACH + HALF_D));
}
