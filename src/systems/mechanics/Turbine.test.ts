import { describe, expect, it } from 'vitest';
import { quatFromEuler } from '@/core/math';
import { Turbine } from './Turbine';
import { breezeAt, windOf } from './wind';

const MODEL = { radius: 1.2, power: 1000, hub: [0, 2, 0] as const, head: [], blades: [] };
const DT = 1 / 60;

function blow(speed: number, { seconds = 30, facing = 0, air = 1.2 } = {}) {
  const turbine = new Turbine(MODEL);
  let watts = 0;
  for (let i = 0; i < seconds / DT; i++)
    watts = turbine.step(DT, windOf(speed), air, quatFromEuler(0, facing, 0));
  return { turbine, watts };
}

describe('aerogenerador', () => {
  it('con el doble de viento da ocho veces más, sin pasar de su potencia', () => {
    const [weak, strong] = [blow(3).watts, blow(6).watts];
    expect(strong / weak).toBeCloseTo(8, 1);
    expect(strong).toBeCloseTo(0.5 * 1.2 * Math.PI * 1.44 * 216 * 0.4, 0);
    expect(blow(15).watts).toBe(1000);
  });

  it.each([0, 1, 2, Math.PI, -2.5])('puesto a %d rad, se vuelve solo hacia el viento', (facing) => {
    const { turbine, watts } = blow(6, { facing });
    // Su cara, +Z girado, mira hacia donde viene: +Z del mundo.
    expect(Math.cos(facing + turbine.yaw)).toBeCloseTo(1, 3);
    expect(watts).toBeCloseTo(blow(6).watts, 0);
    expect(turbine.reading.turning).toBe(false);
  });

  it('de espaldas tarda en volverse, y mientras apenas da', () => {
    const { turbine, watts } = blow(6, { facing: Math.PI - 0.01, seconds: 1 });
    expect(turbine.reading.turning).toBe(true);
    expect(watts).toBe(0);
  });

  it('con muy poco viento o sin aire no arranca, y en un temporal se frena', () => {
    expect(blow(1.5).watts).toBe(0);
    expect(blow(8, { air: 0 }).watts).toBe(0);
    const { turbine, watts } = blow(23);
    expect(watts).toBe(0);
    expect(turbine.reading.stormy).toBe(true);
    expect(turbine.reading.spin).toBeCloseTo(0, 2);
  });
});

describe('viento que cambia', () => {
  const during = (gusts: number, seconds = 3600) =>
    Array.from({ length: seconds }, (_, time) => breezeAt({ wind: 8, gusts }, time));

  it('sin cambios sopla siempre igual y hacia el mismo lado', () => {
    for (const breeze of during(0, 100)) expect(breeze).toEqual({ speed: 8, turn: 0 });
  });

  it('con ellos, de media sopla lo pedido, con ratos flojos, rachas y giros a los dos lados', () => {
    const [speeds, turns] = [during(1).map((b) => b.speed), during(1).map((b) => b.turn)];
    expect(speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length).toBeCloseTo(8, 0);
    expect(Math.min(...speeds)).toBeGreaterThan(0.8);
    expect(Math.min(...speeds)).toBeLessThan(3);
    expect(Math.max(...speeds)).toBeGreaterThan(13);
    expect(Math.min(...turns)).toBeLessThan(-0.8);
    expect(Math.max(...turns)).toBeGreaterThan(0.8);
    expect(Math.hypot(...windOf(8, 0.7))).toBeCloseTo(8);
    expect(windOf(8, 1e-9)[2]).toBeCloseTo(windOf(8)[2]);
  });

  it('un aerogenerador lo sigue', () => {
    const turbine = new Turbine(MODEL);
    let [worst, least, most] = [0, Infinity, 0];
    for (let i = 0; i < 300 * 60; i++) {
      const { speed, turn } = breezeAt({ wind: 8, gusts: 1 }, i / 60);
      const watts = turbine.step(1 / 60, windOf(speed, turn), 1.2, [0, 0, 0, 1]);
      if (i < 600) continue;
      worst = Math.max(worst, Math.abs(Math.sin(turbine.yaw - turn)));
      [least, most] = [Math.min(least, watts), Math.max(most, watts)];
    }
    expect(worst).toBeLessThan(0.3);
    expect(most).toBeGreaterThan(least * 5 + 100);
  });
});
