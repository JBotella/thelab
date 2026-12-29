import { describe, expect, it } from 'vitest';
import { IDENTITY, scale, subtract, type Vec3 } from '@/core/math';
import {
  coilRemanence,
  fieldOf,
  ironPull,
  MU0,
  momentOf,
  polesOf,
  pullBetween,
  tubeDrag,
  wireField,
} from './poles';
import type { MagnetModel } from '@/entities/magnets';

const bar = (length: number, radius: number, remanence = 1.2): MagnetModel => ({
  center: [0, 0, 0],
  axis: [0, 1, 0],
  length,
  radius,
  remanence,
});
const at = (y: number) => ({ position: [0, y, 0] as Vec3, rotation: IDENTITY });

/** T en el eje de un cilindro magnetizado, a `z` de su cara: la fórmula de los fabricantes. */
const onAxis = ({ length: l, radius: r, remanence }: MagnetModel, z: number) =>
  (remanence / 2) * ((z + l) / Math.hypot(z + l, r) - z / Math.hypot(z, r));

describe('imanes', () => {
  it('el campo es el de un imán de verdad, de cerca y de lejos', () => {
    const magnet = bar(0.05, 0.01);
    const poles = polesOf(magnet, at(0));
    for (const [z, slack] of [
      [0.005, 0.2],
      [0.02, 0.15],
      [0.05, 0.08],
      [0.3, 0.02],
    ] as const) {
      const [, y] = fieldOf(poles, [0, 0.025 + z, 0]);
      expect(Math.abs(y / onAxis(magnet, z) - 1), `a ${z} m`).toBeLessThan(slack);
    }
  });

  it('polos iguales se repelen y distintos se atraen, con la cuarta potencia de lejos', () => {
    const magnet = bar(0.02, 0.005);
    const push = (gap: number, flipped: boolean) => {
      const other = polesOf({ ...magnet, axis: [0, flipped ? -1 : 1, 0] }, at(gap));
      return other
        .flatMap((on) => polesOf(magnet, at(0)).map((from) => pullBetween(on, from)[1]))
        .reduce((sum, force) => sum + force, 0);
    };
    expect(push(0.3, false)).toBeLessThan(0);
    expect(push(0.3, true)).toBeGreaterThan(0);
    const moment = momentOf(magnet);
    const far = (3 * MU0 * moment ** 2) / (2 * Math.PI * 0.3 ** 4);
    expect(push(0.3, true) / far).toBeCloseTo(1, 1);
    expect(push(0.2, true) / push(0.4, true)).toBeCloseTo(16, 0);
  });

  it('el hierro siempre es atraído, y una bola lejana, como dice su fórmula', () => {
    const magnet = bar(0.02, 0.005);
    const poles = polesOf(magnet, at(0));
    const [distance, size] = [0.2, 0.01];
    const pull = ironPull(poles, [0, 0, 0], [0, -(distance - size), 0], size);
    const total = pull.reduce((sum, { force }) => sum + force[1], 0);
    const exact = (3 * MU0 * momentOf(magnet) ** 2 * size ** 3) / (Math.PI * distance ** 7);
    expect(total).toBeLessThan(0);
    expect(-total / exact).toBeGreaterThan(0.6);
    expect(-total / exact).toBeLessThan(1.6);
  });

  it('un imán de neodimio de 1 cm se pega a una plancha con decenas de newtons', () => {
    const poles = polesOf(bar(0.02, 0.01), at(0));
    const pull = ironPull(poles, [0, 0, 0], [0, -0.0101, 0], 0.5);
    const total = -pull.reduce((sum, { force }) => sum + force[1], 0);
    expect(total).toBeGreaterThan(40);
    expect(total).toBeLessThan(250);
  });

  it('un hilo largo hace μ₀·I/(2π·d), y en círculos', () => {
    const field = wireField([-5, 0, 0], [5, 0, 0], 10, 0.001, [0, 0.05, 0]);
    expect(Math.hypot(...field)).toBeCloseTo((MU0 * 10) / (2 * Math.PI * 0.05), 7);
    expect(Math.abs(field[2])).toBeCloseTo(Math.hypot(...field), 9);
    const below = wireField([-5, 0, 0], [5, 0, 0], 10, 0.001, [0, -0.05, 0]);
    expect(Math.hypot(...subtract(below, scale(field, -1)))).toBeLessThan(1e-9);
  });

  it('un imán pequeño baja por un tubo de cobre a unos centímetros por segundo', () => {
    const magnet = bar(0.012, 0.006);
    const drag = tubeDrag(momentOf(magnet), { radius: 0.0085, wall: 0.003, conductivity: 5.8e7 });
    const weight = 7500 * Math.PI * 0.006 ** 2 * 0.012 * 9.81;
    expect(weight / drag).toBeGreaterThan(0.02);
    expect(weight / drag).toBeLessThan(0.3);
  });

  it('un núcleo de hierro multiplica el campo de una bobina, hasta que se satura', () => {
    const [bare, cored] = [false, true].map((core) => coilRemanence(300, 0.2, 0.1, core));
    expect(cored! / bare!).toBeGreaterThan(20);
    expect(coilRemanence(300, 100, 0.1, true)).toBeLessThan(2.1);
  });
});
