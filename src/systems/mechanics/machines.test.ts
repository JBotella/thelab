import { expect, it } from 'vitest';
import { createConnection } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import { canRun, isGlass } from './mechanisms';

const runs = (type: string) =>
  canRun({ entities: [createEntity(type)], connections: [], live: false });

it.each([
  'motor.electric',
  'motor.combustion',
  'motor.rocket',
  'motor.propeller',
  'vehicle.kart',
  'electric.battery',
  'chemistry.burette',
])('%s se puede poner en marcha', (type) => expect(runs(type)).toBe(true));

it.each([
  'chemistry.beaker',
  'chemistry.tube',
  'primitive.box',
  'structure.beam',
  'mechanics.gear',
  'mechanics.wing',
  'electric.switch',
])('%s, por sí solo, no', (type) => expect(runs(type)).toBe(false));

it('un péndulo sí: no lleva motor, pero su unión se mueve; soldado, no', () => {
  const [a, b] = [createEntity('primitive.box'), createEntity('primitive.box')];
  const joined = (kind: 'hinge' | 'weld') =>
    canRun({ entities: [a, b], connections: [createConnection(kind, a.id, b.id)], live: false });
  expect(joined('hinge')).toBe(true);
  expect(joined('weld')).toBe(false);
});

it('solo el vidrio sin llave se coge y se vuelca', () => {
  expect(isGlass(createEntity('chemistry.beaker'))).toBe(true);
  expect(isGlass(createEntity('chemistry.burette'))).toBe(false);
  expect(isGlass(createEntity('primitive.box'))).toBe(false);
});
