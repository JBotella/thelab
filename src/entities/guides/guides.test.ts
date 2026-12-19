import { expect, it } from 'vitest';
import { Mixture } from '@/systems/chemistry/Mixture';
import { connectionKinds, linkKey } from '../connections';
import { getEntityMass } from '../mass';
import { createEntity, listParts } from '../registry';
import { guides } from '.';

it('cada componente tiene su ficha, y no sobra ninguna', () => {
  const types = [
    ...listParts().map(({ type }) => type),
    ...connectionKinds.map(({ kind }) => linkKey(kind)),
  ];
  expect(Object.keys(guides).sort()).toEqual(types.sort());
});

it.each(Object.entries(guides))('%s: completa y breve', (_, { what, steps, idea, experiment }) => {
  expect(steps.length).toBeGreaterThanOrEqual(2);
  for (const text of [what, idea, experiment, ...steps]) {
    expect(text).toMatch(/^[A-ZÁÉÍÓÚÑ].*[.…]$/);
    expect(text.length).toBeLessThan(230);
  }
});

// Lo que las fichas invitan a comprobar tiene que salir como dicen.
const mass = (type: string, params = {}) =>
  getEntityMass(createEntity(type, { params, materialId: 'steel' }));

it('las masas que citan', () => {
  const beam = mass('primitive.box', { width: 3, height: 0.3, depth: 0.3 });
  expect(mass('structure.beam') / beam).toBeLessThan(1 / 3);
  const solid = mass('primitive.cylinder', { radius: 0.25, height: 2 });
  expect(mass('primitive.tube') / solid).toBeLessThan(1 / 4);
});

it('los pH que citan', () => {
  const ph = (substance: number, concentration: number) =>
    new Mixture(1, 1, substance, concentration, 0).equilibrium.ph;
  expect(ph(1, 0.1)).toBeCloseTo(1, 1);
  expect(ph(1, 0.01)).toBeCloseTo(2, 1);
  expect(ph(3, 0.1)).toBeCloseTo(2.9, 1);
});
