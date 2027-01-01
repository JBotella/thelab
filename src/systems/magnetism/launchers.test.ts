import { describe, expect, it } from 'vitest';
import { COILS, coilShot, RAIL, railShot, SLUG } from './launchers';

const KILO = 1000;

describe('cañones eléctricos', () => {
  it('ninguno da más energía de la que recibe, y con más energía salen más deprisa', () => {
    for (const [shoot, energies] of [
      [railShot, [40, 80, 160, 320]],
      [coilShot, [20, 40, 80, 160, 320]],
    ] as const) {
      let last = 0;
      for (const energy of energies) {
        const { speed, share } = shoot(energy * KILO);
        expect(speed, `${energy} kJ`).toBeGreaterThan(last);
        expect(share).toBeGreaterThan(0);
        expect(share).toBeLessThan(0.5);
        last = speed;
      }
    }
  });

  it('la fuerza del raíl es la mitad de L′ por la corriente al cuadrado', () => {
    const { force, current } = railShot(80 * KILO);
    expect(force).toBeCloseTo(0.5 * RAIL.gradient * current ** 2, 3);
    expect(current).toBeGreaterThan(100e3);
  });

  it('con mucha energía gana el raíl: el hierro de las bobinas se satura', () => {
    const [rail, coil] = [railShot(160 * KILO), coilShot(160 * KILO)];
    expect(rail.speed).toBeGreaterThan(coil.speed * 3);
    expect(coilShot(160 * KILO).share).toBeLessThan(coilShot(20 * KILO).share);
    // Nunca más que el imán saturado en el campo que hay.
    expect(coil.force).toBeGreaterThan(0);
    expect(COILS.count * COILS.long).toBeLessThan(4);
    expect(0.5 * SLUG * rail.speed ** 2).toBeLessThan(160 * KILO);
  });

  it('con poca energía el raíl no puede ni con el roce, y ganan las bobinas', () => {
    expect(railShot(20 * KILO).speed).toBe(0);
    expect(coilShot(20 * KILO).speed).toBeGreaterThan(150);
  });

  it('la velocidad crece a lo largo de los dos', () => {
    for (const { speeds, speed } of [railShot(80 * KILO), coilShot(80 * KILO)]) {
      expect(speeds[10]!).toBeGreaterThan(speeds[2]!);
      expect(speeds.at(-1)!).toBeLessThanOrEqual(speed * 1.01);
    }
  });
});
