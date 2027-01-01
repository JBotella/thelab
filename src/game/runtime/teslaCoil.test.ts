import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Vec3 } from '@/core/math';
import { CAGE, COIL, isInCage } from '@/game/level/tesla';
import { PLAYER_HIT, TeslaCoil, type TeslaScene } from './TeslaCoil';

const FAR: Vec3 = [-28, 1.66, -10];
const BESIDE: Vec3 = [COIL.x + 2, 1.66, COIL.z];
const CAGED: Vec3 = [CAGE.x, 1.66, CAGE.z];
const scene = (eye: Vec3, metals: TeslaScene['metals'] = () => []): TeslaScene => ({ eye, metals });

/** En qué dan las chispas en unos segundos. */
function hits(coil: TeslaCoil, where: TeslaScene, seconds = 4) {
  const seen = new Map<string | null, number>();
  let last = -1;
  for (let i = 0; i < seconds * 60; i++) {
    coil.step(1 / 60, where);
    for (const { key, hit } of coil.arcs)
      if (key > last) {
        last = key;
        seen.set(hit, (seen.get(hit) ?? 0) + 1);
      }
  }
  return seen;
}
const on = (power: number, rod = 1) => {
  const coil = new TeslaCoil();
  Object.assign(coil, { power, rod });
  coil.toggle();
  return coil;
};
beforeEach(() => {
  let n = 0;
  vi.spyOn(Math, 'random').mockImplementation(() => (n = (n + 0.37) % 1));
});
afterEach(() => vi.restoreAllMocks());

describe('la bobina de Tesla', () => {
  it('sin potencia para llegar a nada, las chispas se pierden en el aire', () => {
    const seen = hits(on(2, 2), scene(FAR));
    expect([...seen.keys()]).toEqual([null]);
    expect(seen.get(null)).toBeGreaterThan(40);
  });

  it('con la varilla cerca, van a ella; con la varilla lejos, a la jaula', () => {
    expect([...hits(on(6, 0), scene(FAR)).keys()]).toEqual(['rod']);
    expect(hits(on(10, 2), scene(FAR)).get('cage')).toBeGreaterThan(10);
  });

  it('a quien se acerca le da, y dentro de la jaula no', () => {
    const open = on(10, 2);
    expect(hits(open, scene(BESIDE)).get(PLAYER_HIT)).toBeGreaterThan(10);
    expect(open.shocks).toBeGreaterThan(10);
    const caged = on(10, 2);
    expect(isInCage(CAGED)).toBe(true);
    hits(caged, scene(CAGED));
    expect(caged.shocks).toBe(0);
    expect(caged.fieldIn(CAGED)).toBe(0);
    expect(caged.fieldIn(BESIDE)).toBeGreaterThan(40e3);
  });

  it('un metal más cerca se lleva las chispas', () => {
    const metals = () => [{ id: 'mío', at: [COIL.x + 1.4, 4, COIL.z] as Vec3 }];
    expect([...hits(on(4, 2), scene(FAR, metals)).keys()]).toEqual(['mío']);
  });

  it('con música, entre nota y nota se calla', () => {
    const coil = on(6);
    coil.hasMusic = true;
    const pitches = new Set<number>();
    for (let i = 0; i < 600; i++) {
      coil.step(1 / 60, scene(FAR));
      pitches.add(Math.round(coil.pitch));
    }
    expect(pitches.has(0)).toBe(true);
    expect(pitches.has(330)).toBe(true);
    expect(pitches.size).toBeGreaterThan(4);
  });
});
