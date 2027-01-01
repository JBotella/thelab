import { describe, expect, it } from 'vitest';
import { accelerate, cyclotronFrequency, gyroRadius, PROJECTILES, spiral } from './cyclotron';

const [proton, deuteron] = PROJECTILES;
const setup = { projectile: proton!, field: 0.5, volts: 0.2, radius: 0.8, detune: 0 };

describe('ciclotrón', () => {
  it('un protón en 1 T da 15,2 millones de vueltas por segundo; un deuterón, la mitad', () => {
    expect(cyclotronFrequency(proton!, 1) / 1e6).toBeCloseTo(15.25, 1);
    expect(cyclotronFrequency(deuteron!, 1) / 1e6).toBeCloseTo(7.63, 1);
  });

  it('la energía con la que sale la ponen el imán y el radio, no el voltaje', () => {
    const last = (volts: number, field = 0.3) =>
      accelerate({ ...setup, volts, field }).laps.at(-1)!;
    expect(last(0.2, 0.5).energy).toBeCloseTo((0.5 * 0.8 * 299.79) ** 2 / (2 * 938.27), 0);
    expect(Math.abs(last(0.1).energy - last(0.2).energy)).toBeLessThan(0.3);
    expect(last(0.1).half).toBeGreaterThan(last(0.2).half * 1.8);
  });

  it('con mucho imán la relatividad les quita el paso, y bajar la frecuencia se lo devuelve', () => {
    const strong = { ...setup, field: 0.8 };
    expect(accelerate(strong).escapes).toBe(false);
    expect(accelerate({ ...strong, detune: -0.01 }).escapes).toBe(true);
  });

  it('con otra frecuencia pierde el paso y no sale', () => {
    expect(accelerate(setup).escapes).toBe(true);
    const lost = accelerate({ ...setup, detune: 0.04 });
    expect(lost.escapes).toBe(false);
    expect(Math.max(...lost.laps.map(({ energy }) => energy))).toBeLessThan(7);
  });

  it('el camino es seguido y se queda dentro', () => {
    const flight = accelerate(setup);
    const path = spiral(flight);
    for (let i = 1; i < path.length; i++) {
      const [a, b] = [path[i - 1]!, path[i]!];
      expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(0.15);
    }
    expect(Math.max(...path.map(([x, y]) => Math.hypot(x, y)))).toBeLessThan(0.95);
    expect(gyroRadius(proton!, 0.5, flight.laps.at(-1)!.energy)).toBeGreaterThanOrEqual(0.8);
  });
});
