import { expect, it } from 'vitest';
import { alloyOf, mixed, partsOf, volumeOfMix } from './alloys';
import { getMaterial } from './catalog';
import { thermalOf } from './thermal';

it('cada mezcla da su aleación, y la chatarra casi pura no cambia', () => {
  expect(alloyOf({ copper: 9, tin: 1 })).toBe('bronze');
  expect(alloyOf({ copper: 7, zinc: 3 })).toBe('brass');
  expect(alloyOf({ tin: 6, lead: 4 })).toBe('solder');
  expect(alloyOf({ gold: 3, copper: 1 })).toBe('rose-gold');
  expect(alloyOf({ copper: 99, tin: 1 })).toBe('copper');
  expect(alloyOf({ aluminium: 3, gold: 2 })).toBe('aluminium');
});

it('fundir dos trozos de bronce sigue dando bronce, con toda su masa', () => {
  const parts = mixed(partsOf('bronze', 2), partsOf('bronze', 1));
  expect(alloyOf(parts)).toBe('bronze');
  expect(parts.copper! + parts.tin!).toBeCloseTo(3, 9);
  expect(volumeOfMix(parts)).toBeCloseTo(3 / getMaterial('bronze').physical.density, 9);
});

it('una aleación se funde antes que el metal del que más lleva', () => {
  const at = (id: string) => thermalOf(id).limit;
  expect(at('bronze')).toBeLessThan(at('copper'));
  expect(at('brass')).toBeLessThan(at('copper'));
  expect(at('solder')).toBeLessThan(at('tin'));
  expect(at('rose-gold')).toBeLessThan(at('gold'));
});
