import { expect, it } from 'vitest';
import { makeRoom, type LabelBox } from './labelRoom';

const box = (x: number, y: number, more: Partial<LabelBox> = {}): LabelBox => ({
  x,
  y,
  halfWide: 2,
  halfHigh: 0.5,
  shifts: [0, 1.5, -1.5],
  last: null,
  ...more,
});

it('los que no chocan se quedan en su sitio', () => {
  expect(makeRoom([box(0, 0), box(5, 0), box(0, 3)])).toEqual([0, 0, 0]);
});

it('el segundo se aparta, y el que no cabe no sale', () => {
  expect(makeRoom([box(0, 0), box(1, 0.2), box(1, 0.1), box(1, 0)])).toEqual([0, 1.5, -1.5, null]);
});

it('uno que ya se había apartado no vuelve a saltar', () => {
  expect(makeRoom([box(0, 0), box(9, 0, { last: -1.5 })])).toEqual([0, -1.5]);
});
