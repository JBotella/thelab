import { describe, expect, it } from 'vitest';
import { quatFromEuler } from '@/core/math';
import { Turbine } from './Turbine';
import { windOf } from './wind';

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
