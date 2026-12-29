import { describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { atDoor, PHYSICS, roomCenter, SIDE_ROOMS } from './dimensions';
import { lightBetween } from './walls';
import { LAMP_POSTS } from './yard';

const lamps = LAMP_POSTS.map(([x, z]): Vec3 => [x, 4.7, z]);
const raised = (at: Vec3, y: number): Vec3 => [at[0], y, at[2]];
/** Lo que llega a un punto de todas las farolas juntas. */
const fromLamps = (to: Vec3, lift: number) =>
  lamps.reduce((sum, lamp) => sum + lightBetween(lamp, to, lift), 0);

describe('lo que tapa la luz', () => {
  it('con la persiana cerrada, las farolas no alumbran el suelo de la nave ni las salas', () => {
    for (let x = -11.5; x < 12; x += 0.5) {
      for (let z = -7.5; z < 8; z += 0.5) expect(fromLamps([x, 0, z], 0)).toBe(0);
    }
    for (const room of SIDE_ROOMS.filter(({ name }) => name !== 'ELECTRÓNICA')) {
      expect(fromLamps(roomCenter(room), 0)).toBe(0);
    }
  });

  it('por la persiana entra más luz cuanto más abierta está', () => {
    const lamp: Vec3 = [4, 4.7, 20];
    const deep = (lift: number) => {
      let reach = 8;
      for (let z = 8; z > -8; z -= 0.1) if (lightBetween(lamp, [4, 0, z], lift) > 0.5) reach = z;
      return reach;
    };
    expect(deep(0)).toBe(8);
    expect(deep(1)).toBeLessThan(6);
    expect(deep(4)).toBeLessThan(deep(1));
  });

  it('fuera no estorba nada, y dentro de una zona tampoco', () => {
    expect(lightBetween([-9, 4.7, 13], [-5, 0, 18], 0)).toBe(1);
    expect(lightBetween([0.5, 6.7, 0.5], [-8, 0, -6], 0)).toBe(1);
    // La segunda planta está abierta a la nave.
    expect(lightBetween([-2, 7, -12.5], [-2, 5, 4], 0)).toBe(1);
  });

  it('de sala a sala solo pasa por las puertas', () => {
    const lamp = raised(roomCenter(PHYSICS), 3.4);
    expect(lightBetween(lamp, [0, 1, -13], 0)).toBe(0);
    expect(lightBetween(lamp, raised(roomCenter(PHYSICS), 6), 0)).toBe(0);
    expect(lightBetween(raised(lamp, 1.5), atDoor(PHYSICS, -1, 1), 0)).toBeGreaterThan(0.9);
    expect(lightBetween(lamp, [2, 1, -6], 0)).toBe(0);
  });
});
