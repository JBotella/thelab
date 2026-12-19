import { describe, expect, it } from 'vitest';
import type { Bounds } from './geometry';
import { moveInZones, nearestInZones, reachInZones } from './zones';

/** Dos salas separadas por un muro (x de 4 a 6) y unidas por una puerta en z de 0 a 2. */
const ZONES: Bounds[] = [
  { min: [0, 0, 0], max: [4, 3, 10] },
  { min: [3, 0, 0], max: [7, 2, 2] },
  { min: [6, 0, 0], max: [20, 3, 10] },
];

describe('zonas comunicadas', () => {
  it('se pasa de una a otra por la puerta', () => {
    expect(moveInZones([2, 1, 1], [10, 1, 1], ZONES)).toEqual([10, 1, 1]);
  });

  it('no se atraviesa el muro, ni de un salto', () => {
    expect(moveInZones([2, 1, 8], [10, 1, 8], ZONES)).toEqual([4, 1, 8]);
  });

  it('junto al muro se resbala', () => {
    expect(moveInZones([4, 1, 5], [4.5, 1, 6], ZONES)).toEqual([4, 1, 6]);
  });

  it('un camino que empieza en una pared cuenta desde que entra en la sala', () => {
    expect(reachInZones([-1, 1, 5], [4, 0, 0], ZONES)).toBe(1);
    expect(reachInZones([-1, 1, 5], [-4, 0, 0], ZONES)).toBeNull();
    expect(reachInZones([-1, 1, 5], [10, 0, 0], ZONES)).toBeCloseTo(0.5);
  });

  it('un punto de fuera se lleva a la zona más cercana', () => {
    expect(nearestInZones([5.8, 1, 8], ZONES)).toEqual([6, 1, 8]);
  });
});
