import { describe, expect, it } from 'vitest';
import { Lasers } from './Lasers';

const rowOf = (rig: Lasers, name: string) => rig.read().rows.find(([label]) => label === name)?.[1];

describe('sala de láseres', () => {
  it('cambia el dibujo con el color y con la separación', () => {
    const rig = new Lasers();
    expect(rowOf(rig, 'Una franja cada')).toBe('25,3 mm');
    rig.act('adjust');
    expect(rowOf(rig, 'Una franja cada')).toBe('10,1 mm');
    rig.act('color');
    expect(rowOf(rig, 'Una franja cada')).toBe('8,5 mm');
  });

  it('en el interferómetro cuenta un anillo por cada media onda', () => {
    const rig = new Lasers();
    for (let i = 0; i < 5; i++) rig.act('target');
    expect(rig.target.kind).toBe('interferometer');
    rig.act('adjust');
    for (let i = 0; i < 600; i++) rig.step(1 / 60);
    // 2,5 µm en 10 s, a 316,5 nm cada uno.
    expect(rowOf(rig, 'Anillos que han nacido')).toBe('7,9');
    rig.act('target');
    expect(rig.moved).toBe(0);
  });
});
