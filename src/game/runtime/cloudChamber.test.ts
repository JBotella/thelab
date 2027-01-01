import { describe, expect, it } from 'vitest';
import { SHIELDS } from '@/systems/quantum/radiation';
import { CloudChamber, COUNTS } from './CloudChamber';

const luck = () => {
  let n = 7;
  return () => (n = (n * 16807) % 2147483647) / 2147483647;
};
const count = (chamber: CloudChamber) => {
  for (let i = 0; i <= COUNTS * 60; i++) chamber.step(1 / 60);
};

describe('la cámara de niebla', () => {
  it('el contador da lo que toca con cada blindaje, y guarda las medidas de la fuente', () => {
    const chamber = new CloudChamber(luck());
    chamber.choose({ source: 1 });
    for (const shield of SHIELDS.keys()) {
      chamber.choose({ shield });
      count(chamber);
    }
    const [none, paper, , lead] = chamber.measured;
    expect(none!).toBeGreaterThan(120);
    expect(none!).toBeLessThan(160);
    expect(paper!).toBeLessThan(3);
    expect(lead!).toBeLessThan(3);
    chamber.choose({ source: 3 });
    expect(chamber.measured.every((one) => one === null)).toBe(true);
  });

  it('sin fuente también hay rastros, y con ella muchos más', () => {
    const chamber = new CloudChamber(luck());
    const seen = () => {
      let n = 0;
      for (let i = 0; i < 600; i++) {
        chamber.step(1 / 60);
        n += chamber.takeTracks().length;
      }
      return n;
    };
    const quiet = seen();
    expect(quiet).toBeGreaterThan(3);
    chamber.choose({ source: 2 });
    expect(seen()).toBeGreaterThan(quiet * 4);
  });

  it('si nadie mira, no acumula rastros sin fin', () => {
    const chamber = new CloudChamber(luck());
    chamber.choose({ source: 2 });
    for (let i = 0; i < 6000; i++) chamber.step(1 / 60);
    expect(chamber.takeTracks().length).toBeLessThanOrEqual(40);
  });
});
