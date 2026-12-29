import { describe, expect, it } from 'vitest';
import { cross, dot } from '@/core/math';
import { cityNamed } from './cities';
import { daysOf, horizonAt } from './ephemeris';
import {
  ARCSECOND,
  axesOf,
  companionAt,
  DOUBLES,
  fieldOf,
  frameAt,
  GLOBE_NAMES,
  inView,
  planeAt,
  ringTilt,
  sightOf,
} from './telescope';
import { moonsOf } from './moons';

const place = cityNamed('Madrid');
const at = (date: string) => daysOf(new Date(date));
const NOW = at('2026-12-28T22:00:00Z');

describe('lo que se ve por el telescopio', () => {
  it('cada astro tiene el tamaño de los anuarios', () => {
    // Segundos de arco de lado a lado, de menos a más.
    const usual = {
      Sol: [1887, 1953],
      Luna: [1740, 2050],
      Mercurio: [4.4, 13.5],
      Venus: [9.5, 67],
      Marte: [3.4, 25.2],
      Júpiter: [29.7, 50.2],
      Saturno: [14.4, 20.8],
      Urano: [3.2, 4.2],
      Neptuno: [2.1, 2.5],
      Plutón: [0.06, 0.12],
    };
    for (const name of GLOBE_NAMES) {
      const across = (2 * sightOf(name, NOW, place).size) / ARCSECOND;
      expect(across, name).toBeGreaterThan(usual[name][0]!);
      expect(across, name).toBeLessThan(usual[name][1]!);
    }
  });

  it('los anillos de Saturno, de canto en marzo de 2025 y muy abiertos en octubre de 2017', () => {
    expect(Math.abs(ringTilt(at('2025-03-23T12:00:00Z'), place))).toBeLessThan(0.6);
    expect(ringTilt(at('2017-10-16T12:00:00Z'), place)).toBeCloseTo(27, 0);
  });

  it('la Luna enseña siempre la misma cara, con su balanceo', () => {
    for (let day = 0; day < 30; day += 3) {
      const { way, distance } = sightOf('Luna', NOW + day, place);
      const { pole, prime } = axesOf('Luna', NOW + day, distance);
      expect(dot(pole, prime)).toBeCloseTo(0);
      // El meridiano cero mira hacia aquí, con menos de 11° de diferencia.
      expect(-dot(prime, way)).toBeGreaterThan(Math.cos((11 * Math.PI) / 180));
    }
  });

  it('las lunas de Júpiter, a su distancia, y en el plano de su ecuador', () => {
    const { distance, way } = sightOf('Júpiter', NOW, place);
    const { pole } = axesOf('Júpiter', NOW, distance);
    const far = moonsOf('Júpiter', NOW, distance, way).map(({ from }) => from);
    [421.8e6, 671.1e6, 1070.4e6, 1882.7e6].forEach((usual, i) => {
      expect(Math.hypot(...far[i]!) / usual).toBeCloseTo(1, 1);
      expect(Math.abs(dot(far[i]!, pole)) / usual).toBeLessThan(0.02);
    });
  });

  it('por el ocular, el cenit queda arriba y el oeste, a la derecha mirando al sur', () => {
    const horizon = horizonAt(NOW, place.latitude, place.longitude);
    const south = horizon.north.map((n, i) => -n * 0.8 + horizon.zenith[i]! * 0.6) as never;
    const frame = frameAt(south, horizon.zenith);
    expect(inView(frame, horizon.zenith)[1]).toBeCloseTo(0.8);
    expect(inView(frame, horizon.east)[0]).toBeCloseTo(-1);
    expect(dot(cross(frame.right, frame.up), frame.way)).toBeCloseTo(-1);
    const [x, y] = planeAt(frameAt(south, horizon.zenith, [0.001, -0.002]), south)!;
    expect(x).toBeCloseTo(-0.001, 5);
    expect(y).toBeCloseTo(0.002, 5);
  });

  it('la compañera de una estrella está a su distancia, y cabe en el campo', () => {
    const way = [1, 0, 0] as const;
    const other = companionAt(way, DOUBLES.Albireo!);
    expect(Math.acos(dot(way, other)) / ARCSECOND).toBeCloseTo(34.6, 1);
    expect(34.6 * ARCSECOND).toBeLessThan(fieldOf(1000));
  });
});
