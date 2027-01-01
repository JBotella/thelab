import { describe, expect, it } from 'vitest';
import {
  AIR,
  HELIUM,
  machOf,
  reflected,
  ROOM_PRESSURE,
  shockStrength,
  ShockTube,
  soundOf,
} from './shockTube';

describe('tubo de choque', () => {
  it('las fórmulas dan lo de las tablas', () => {
    expect(soundOf(AIR)).toBeCloseTo(343, 0);
    // Con 10 veces la presión, aire contra aire: Mach 1,61.
    expect(machOf(shockStrength(AIR, 10))).toBeCloseTo(1.61, 1);
    // Una onda floja se duplica al rebotar; una muy fuerte, hasta 8 veces.
    expect((reflected(1.01) - 1) / 0.01).toBeCloseTo(2, 1);
    expect(reflected(1e6) / 1e6).toBeCloseTo(8, 1);
  });

  for (const [driver, ratio] of [
    [AIR, 3],
    [AIR, 10],
    [HELIUM, 10],
  ] as const)
    it(`${driver.name} a ${ratio}: la onda calculada va como dice la fórmula, y rebota igual`, () => {
      const tube = new ShockTube(5.6, 2.2, driver, ratio);
      const before = tube.massTotal;
      const strength = shockStrength(driver, ratio);
      tube.step(0.002);
      const first = tube.front!;
      tube.step(0.002);
      const speed = (tube.front! - first) / 0.002;
      expect(speed / (machOf(strength) * soundOf(AIR))).toBeGreaterThan(0.97);
      expect(speed / (machOf(strength) * soundOf(AIR))).toBeLessThan(1.03);
      let most = 0;
      for (let i = 0; i < 50; i++) {
        tube.step(0.0001);
        most = Math.max(most, tube.atWall);
      }
      const expected = (reflected(strength) - 1) * ROOM_PRESSURE;
      expect(most / expected).toBeGreaterThan(0.94);
      expect(most / expected).toBeLessThan(1.06);
      expect(tube.massTotal / before).toBeCloseTo(1, 6);
    });
});
