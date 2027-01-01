import { expect, it } from 'vitest';
import { Plaza } from './Plaza';

const scale = (plaza: Plaza) =>
  plaza.read().rows.find(([label]) => label === 'Una báscula marcaría')![1];

it('la báscula cuenta con tu masa, y avisa para que se recuerde', () => {
  const plaza = new Plaza();
  expect(scale(plaza)).toBe('13,2 kg');
  let told = 0;
  plaza.onMass = (kg) => (told = kg);
  const own = plaza.settings().find(({ label }) => label === 'Tu masa')!;
  if (own.kind !== 'range') throw new Error('Tu masa no es un mando');
  own.set(60);
  expect(told).toBe(60);
  // 60 kg · 1,62 / 9,81
  expect(scale(plaza)).toBe('9,9 kg');
  plaza.act('next');
  expect(scale(plaza)).toBe('22,8 kg');
  expect(plaza.read().rows.find(([label]) => label === 'Tu masa')![1]).toMatch(/^60 kg/);
});
