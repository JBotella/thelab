import { enterBounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import type { Station } from './types';

/** Metros a los que alcanza la mano. */
const REACH = 4;

/** El puesto al que se apunta: el primero que cruza la mirada. `wall`: m a lo que tapa la vista. */
export function stationAt(
  stations: readonly Station[],
  origin: Vec3,
  direction: Vec3,
  wall = Infinity,
): Station | null {
  let found: Station | null = null;
  let nearest = Infinity;
  for (const station of stations) {
    const at = enterBounds(station.bounds, origin, direction);
    if (at === null || at >= nearest || at > (station.reach ?? REACH) || at > wall + 0.3) continue;
    [found, nearest] = [station, at];
  }
  return found;
}
