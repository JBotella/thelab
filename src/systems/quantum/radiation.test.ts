import { describe, expect, it } from 'vitest';
import {
  alphaRange,
  betaRange,
  CHAMBER_CM,
  MAGNET,
  passes,
  SHIELDS,
  SOURCES,
  strayTrack,
  trackOf,
} from './radiation';

const [none, paper, aluminium, lead] = SHIELDS as unknown as [
  (typeof SHIELDS)[number],
  (typeof SHIELDS)[number],
  (typeof SHIELDS)[number],
  (typeof SHIELDS)[number],
];
const source = (name: string) => SOURCES.find((one) => one.name.startsWith(name))!;
const luck = (seed = 1) => {
  let n = seed;
  return () => (n = (n * 16807) % 2147483647) / 2147483647;
};

describe('radiactividad', () => {
  it('el papel para las alfas, el aluminio las betas, y el plomo casi todas las gammas', () => {
    const [alpha, beta, gamma] = [source('Americio'), source('Estroncio'), source('Cobalto')];
    expect(passes(alpha, none)).toBe(1);
    expect(passes(alpha, paper)).toBe(0);
    expect(passes(beta, paper)).toBeGreaterThan(0.9);
    expect(passes(beta, aluminium)).toBe(0);
    expect(passes(gamma, paper)).toBeGreaterThan(0.99);
    expect(passes(gamma, aluminium)).toBeCloseTo(0.93, 2);
    expect(passes(gamma, lead)).toBeCloseTo(0.037, 2);
  });

  it('los alcances son los de las tablas: 4 cm de aire una alfa, 1 g/cm² una beta de 2,28 MeV', () => {
    expect(alphaRange(5.49)).toBeCloseTo(4.1, 1);
    expect(betaRange(2.28)).toBeCloseTo(1.06, 1);
  });

  it('las alfas son cortas e iguales; las betas, largas', () => {
    const random = luck();
    const long = (name: string) =>
      Array.from({ length: 80 }, () => {
        const points = trackOf(source(name), none, 0, random)!.points;
        const [[a, b], [c, d]] = [points[0]!, points.at(-1)!];
        return Math.hypot(c - a, d - b);
      });
    const alphas = long('Americio');
    expect(Math.max(...alphas) - Math.min(...alphas)).toBeLessThan(0.2);
    const betas = long('Estroncio').sort((a, b) => a - b);
    expect(betas[40]!).toBeGreaterThan(20);
  });

  it('con el papel, las alfas acaban en él', () => {
    const random = luck(5);
    for (let i = 0; i < 50; i++) {
      const { points } = trackOf(source('Americio'), paper, 0, random)!;
      expect(points[1]![0]).toBeLessThanOrEqual(CHAMBER_CM.shield + 1e-9);
    }
  });

  it('el imán tuerce las betas siempre hacia el mismo lado, y apenas los muones', () => {
    const bend = (field: number) => {
      const random = luck(3);
      let turned = 0;
      for (let i = 0; i < 60; i++) {
        const { points } = trackOf(source('Estroncio'), none, field, random)!;
        const way = (k: number) =>
          Math.atan2(points[k + 1]![1] - points[k]![1], points[k + 1]![0] - points[k]![0]);
        if (points.length > 12) turned += Math.sin(way(10) - way(0));
      }
      return turned / 60;
    };
    expect(Math.abs(bend(0))).toBeLessThan(0.1);
    expect(bend(MAGNET)).toBeGreaterThan(0.1);
    const random = luck(9);
    for (let i = 0; i < 100; i++) {
      const track = strayTrack(MAGNET, random);
      if (track.ray === 'muon') expect(track.points).toHaveLength(2);
    }
  });
});
