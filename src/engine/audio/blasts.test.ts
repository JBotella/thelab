import { describe, expect, it } from 'vitest';
import { explosion, gunshot } from './blasts';
import { echoOf, ROOMS, type Space } from './rooms';

const RATE = 48_000;
const peak = (samples: Float32Array) => samples.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
const energy = (samples: Float32Array, from = 0, to = Infinity) =>
  samples
    .subarray(Math.round(from * RATE), Math.min(samples.length, Math.round(to * RATE)))
    .reduce((sum, value) => sum + value * value, 0);
/** s hasta que ha pasado el 90 % de la energía. */
const lasts = (samples: Float32Array) => {
  const whole = energy(samples);
  let sum = 0;
  return samples.findIndex((value) => (sum += value * value) > whole * 0.9) / RATE;
};
/** Lo agudo que es: cuánto cambia de una muestra a la siguiente. */
const bright = (samples: Float32Array) => {
  let steps = 0;
  for (let i = 1; i < samples.length; i++) steps += (samples[i]! - samples[i - 1]!) ** 2;
  return steps / energy(samples);
};
const sharpness = (samples: Float32Array) =>
  samples.findIndex((value) => Math.abs(value) > 0.5) / RATE;

describe('estampidos', () => {
  const all = {
    aire: gunshot(RATE, 0, 170),
    pequeña: gunshot(RATE, 0.08, 330),
    pistola: gunshot(RATE, 0.4, 360),
    fusil: gunshot(RATE, 2.9, 840),
    enorme: gunshot(RATE, 15, 890),
    carga: explosion(RATE, 0.4, 'detonation'),
    grande: explosion(RATE, 1, 'detonation'),
    gasolina: explosion(RATE, 1, 'fireball'),
  };

  it('ninguno satura ni acaba en un chasquido', () => {
    for (const [name, samples] of Object.entries(all)) {
      expect(samples.every(Number.isFinite), name).toBe(true);
      expect(peak(samples), name).toBeGreaterThan(0.8);
      expect(peak(samples), name).toBeLessThanOrEqual(1);
      expect(Math.abs(samples.at(-1)!), name).toBeLessThan(0.001);
    }
  });

  it('con más pólvora dura más y es más grave', () => {
    const shots = [all.pequeña, all.pistola, all.fusil, all.enorme];
    for (const [i, shot] of shots.entries()) {
      if (i === 0) continue;
      expect(lasts(shot)).toBeGreaterThan(lasts(shots[i - 1]!));
      expect(bright(shot)).toBeLessThan(bright(shots[i - 1]!));
    }
    expect(lasts(all.enorme)).toBeLessThan(lasts(all.grande));
    expect(bright(all.aire)).toBeGreaterThan(bright(all.enorme) * 3);
  });

  it('lo que detona golpea en un instante y la gasolina empuja más despacio', () => {
    expect(sharpness(all.grande)).toBeLessThan(0.002);
    expect(sharpness(all.fusil)).toBeLessThan(0.003);
    expect(sharpness(all.gasolina)).toBeGreaterThan(sharpness(all.grande) * 3);
  });

  it('cada sala se apaga a su paso, y distinto en cada oído', () => {
    const tail = Object.fromEntries(
      (Object.keys(ROOMS) as Space[]).map((space) => [space, lasts(echoOf(RATE, space, 0))]),
    ) as Record<Space, number>;
    expect(tail.room).toBeLessThan(tail.basement);
    expect(tail.basement).toBeLessThan(tail.hall);
    expect(energy(echoOf(RATE, 'hall', 0))).toBeCloseTo(1, 3);
    expect(echoOf(RATE, 'hall', 0)[5000]).not.toBe(echoOf(RATE, 'hall', 1)[5000]);
  });
});
