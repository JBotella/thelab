import { describe, expect, it } from 'vitest';
import { PRESS, punchOf, supportOf } from '@/game/level/press';
import { CRUSHABLES } from '@/systems/materials/crushing';
import { Press } from './Press';

function crush(is: string, seconds = 60) {
  const press = new Press();
  press.load(CRUSHABLES.findIndex((one) => one.is === is));
  press.press();
  for (let i = 0; i < seconds * 60 && press.phase === 'down'; i++) press.step(1 / 60);
  return press;
}
const settle = (press: Press) => {
  for (let i = 0; i < 1200 && press.isMoving; i++) press.step(1 / 60);
};

describe('prensa', () => {
  it('con el acero llega a su tope antes de dejarlo plano, y se para sola', () => {
    const press = crush('steel');
    expect(press.hasMaxed).toBe(true);
    expect(press.record.most).toBe(PRESS.most);
    expect(press.record.yielded).toBeCloseTo(250e6 * CRUSHABLES[0]!.area, 0);
    expect(press.record.strain).toBeGreaterThan(0.2);
    expect(press.record.strain).toBeLessThan(0.7);
    settle(press);
    expect(press.headAt(1)).toBe(PRESS.top);
  });

  it('el hormigón se rompe y la fuerza cae', () => {
    const { isBroken, record } = crush('concrete', 8);
    expect(isBroken).toBe(true);
    const peak = record.samples.findIndex(([, force]) => force === record.yielded);
    expect(record.samples[peak + 1]![1]).toBeLessThan(record.yielded! * 0.1);
  });

  it('la goma recupera su altura, y el aluminio no', () => {
    for (const [is, comesBack] of [
      ['rubber', true],
      ['aluminium', false],
    ] as const) {
      const press = crush(is, 6);
      expect(press.record.strain, is).toBeGreaterThan(0.15);
      press.raise();
      settle(press);
      if (comesBack) expect(press.left).toBeCloseTo(press.specimen.height, 6);
      else expect(press.left).toBeLessThan(press.specimen.height * 0.85);
    }
  });

  it('el coche acaba en un palmo de chatarra', () => {
    const press = crush('car');
    expect(press.left).toBeLessThan(0.25);
    expect(press.record.energy).toBeGreaterThan(300e3);
  });

  it('a mitad se puede subir y volver a apretar: sigue donde iba', () => {
    const press = crush('foam', 5);
    const { strain } = press.record;
    expect(strain).toBeGreaterThan(0.1);
    press.raise();
    settle(press);
    press.press();
    for (let i = 0; i < 600 && press.force === 0; i++) press.step(1 / 60);
    expect(press.record.strain).toBeGreaterThan(strain);
    expect(press.record.strain).toBeLessThan(strain + 0.01);
    expect(press.headAt(1)).toBeCloseTo(supportOf(0.5) + punchOf(0.5) + press.left, 6);
  });
});
