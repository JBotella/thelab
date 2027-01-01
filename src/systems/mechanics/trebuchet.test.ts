import { describe, expect, it } from 'vitest';
import { besideBeam, rangeOf, REBUFF, Trebuchet, type TrebuchetModel } from './trebuchet';

const MODEL: TrebuchetModel = {
  ...{ axle: 4.2, long: 6, short: 1.6, beam: 180, weight: 2000, hanger: 1.1 },
  ...{ sling: 5, load: 30, release: 45, gravity: 9.81 },
};
function shoot(change: Partial<TrebuchetModel> = {}) {
  const machine = new Trebuchet({ ...MODEL, ...change });
  machine.fire();
  for (let i = 0; i < 300 && !machine.isReleased; i++) machine.step(1 / 60);
  const { model } = machine;
  const thrown = machine.thrown ?? { ...machine.pose, given: machine.given };
  const speed = Math.hypot(...thrown.velocity);
  const energy = model.load * (speed ** 2 / 2 + model.gravity * thrown.load[1]);
  return { machine, share: energy / thrown.given, range: rangeOf(thrown, model.gravity) };
}

describe('catapulta de contrapeso', () => {
  it('no da más energía de la que pierde el contrapeso, y aprovecha más de la mitad', () => {
    const { share, machine } = shoot();
    expect(machine.isReleased).toBe(true);
    expect(share).toBeGreaterThan(0.5);
    expect(share).toBeLessThan(0.9);
  });

  it('las barras no se estiran', () => {
    const { pose } = shoot().machine;
    const far = (a: readonly number[], b: readonly number[]) =>
      Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);
    expect(far(pose.tip, [0, 4.2])).toBeCloseTo(6, 2);
    expect(far(pose.butt, pose.tip)).toBeCloseTo(7.6, 2);
    expect(far(pose.weight, pose.butt)).toBeCloseTo(1.1, 2);
  });

  it('al soltarse, la honda sigue volteando y acaba colgando de la punta', () => {
    const { machine } = shoot();
    let highest = 0;
    const far = () => {
      const { tip, load } = machine.pose;
      return Math.hypot(tip[0] - load[0], tip[1] - load[1]);
    };
    for (let i = 0; i < 120; i++) {
      machine.step(1 / 60);
      highest = Math.max(highest, machine.pose.load[1]);
      expect(far()).toBeLessThan(5.05);
      expect(machine.pose.load[1]).toBeGreaterThanOrEqual(0);
    }
    expect(highest).toBeGreaterThan(10);
  });

  it('la honda vacía da en el brazo y no lo atraviesa', () => {
    for (const change of [{}, { weight: 4000, load: 80 }, { sling: 3 }, { sling: 6.5 }]) {
      const { machine } = shoot(change);
      let [side, closest] = [0, Infinity];
      for (let i = 0; i < 1200; i++) {
        machine.step(1 / 60);
        const { tip, butt, load } = machine.pose;
        const { along, aside } = besideBeam(tip, butt, load);
        // Más allá de la punta sí puede cambiar de lado.
        if (along < 0.1) side = 0;
        else {
          if (side !== 0) expect(Math.sign(aside)).toBe(side);
          side = Math.sign(aside);
          closest = Math.min(closest, Math.abs(aside));
        }
      }
      expect(closest).toBeGreaterThan(REBUFF - 0.06);
    }
  });

  it('más contrapeso llega más lejos, y más carga, menos', () => {
    const usual = shoot().range;
    expect(shoot({ weight: 4000 }).range).toBeGreaterThan(usual * 1.5);
    expect(shoot({ load: 66 }).range).toBeLessThan(usual * 0.6);
  });

  it('hay un largo de honda y un ángulo mejores que los demás', () => {
    const usual = shoot().range;
    for (const change of [{ sling: 3 }, { release: 20 }, { release: 70 }])
      expect(shoot(change).range).toBeLessThan(usual);
  });

  it('sin disparar, no se mueve; y con poco peso, no la levanta', () => {
    const machine = new Trebuchet(MODEL);
    const before = machine.pose;
    machine.step(1);
    expect(machine.pose).toEqual(before);
    expect(shoot({ weight: 300, load: 100 }).machine.isReleased).toBe(false);
  });
});
