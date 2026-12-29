import { describe, expect, it } from 'vitest';
import { add, dot, scale } from '@/core/math';
import { cityNamed } from './cities';
import { MOON_COUNT, moonsOf } from './moons';
import { ARCSECOND, compassAt, sightOf } from './telescope';

const place = cityNamed('Madrid');

/** De JPL Horizons, desde la Tierra: segundos de arco al este y al norte de Saturno. */
const HORIZONS: [days: number, moons: Record<string, [number, number]>][] = [
  [
    3455,
    {
      Encélado: [-26.1, -3.8],
      Tetis: [-16.1, 0.4],
      Dione: [-54.2, -4.7],
      Rea: [-65.8, -7.9],
      Titán: [-98.3, 0.3],
      Jápeto: [-480.2, 48.1],
    },
  ],
  [
    9859.25,
    {
      Encélado: [32.8, -3.3],
      Tetis: [14.2, 2.9],
      Dione: [41, -6.5],
      Rea: [-33.7, -5.4],
      Titán: [-152.5, 19],
      Jápeto: [-384.9, -140],
    },
  ],
  [
    10155.5,
    {
      Encélado: [29.5, 4.7],
      Tetis: [41.5, 3.7],
      Dione: [53.2, 5.4],
      Rea: [18, 18.2],
      Titán: [199.4, -15],
      Jápeto: [-208.5, 76.5],
    },
  ],
  [
    11455.75,
    {
      Encélado: [28.5, -5.8],
      Tetis: [-7.3, -17.4],
      Dione: [50.5, 7.6],
      Rea: [62.7, -13.4],
      Titán: [-111.7, 47.5],
      Jápeto: [-415.6, -155.1],
    },
  ],
];

describe('lunas de Saturno', () => {
  it('salen donde dice la NASA, a menos de dos segundos y medio de arco', () => {
    for (const [days, usual] of HORIZONS) {
      const { way, distance } = sightOf('Saturno', days, place);
      const { east, north } = compassAt(way);
      const moons = moonsOf('Saturno', days, distance, way);
      expect(moons).toHaveLength(MOON_COUNT.Saturno!);
      for (const { name, from } of moons) {
        const to = add(scale(way, distance), from);
        const deep = dot(to, way) * ARCSECOND;
        const [x, y] = usual[name]!;
        const off = Math.hypot(dot(to, east) / deep - x, dot(to, north) / deep - y);
        expect(off, `${name}, ${days}`).toBeLessThan(2.5);
      }
    }
  });

  it('Jápeto brilla más al oeste de Saturno que al este', () => {
    const mags = Array.from({ length: 80 }, (_, i) => {
      const { way, distance } = sightOf('Saturno', 9859 + i, place);
      return moonsOf('Saturno', 9859 + i, distance, way).find(({ name }) => name === 'Jápeto')!.mag;
    });
    expect(Math.min(...mags)).toBeCloseTo(10.2, 1);
    expect(Math.max(...mags)).toBeCloseTo(11.9, 1);
  });

  it('los demás planetas no llevan', () => {
    expect(moonsOf('Marte', 0, 1e11, [1, 0, 0])).toEqual([]);
  });
});
