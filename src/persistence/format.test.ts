import { expect, it } from 'vitest';
import { createEntity, listParts } from '@/entities/registry';
import type { WorldDocument } from '@/entities/types';
import { CURRENT_VERSION, parseLab, serializeLab } from './format';

const withAllParts = (): WorldDocument => {
  const all = listParts().map(({ type }) => createEntity(type));
  return {
    schemaVersion: 3,
    connections: {},
    running: [],
    id: 'prueba',
    name: 'Prueba',
    simulation: { gravity: [0, -9.81, 0] },
    entities: Object.fromEntries(all.map((entity) => [entity.id, entity])),
  };
};

/** Guarda, modifica el JSON a mano y vuelve a leer. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- se estropea a propósito
function tamper(change: (world: any) => void) {
  const file = JSON.parse(serializeLab(withAllParts(), 1));
  change(file.world);
  return () => parseLab(JSON.stringify(file));
}
const first = (world: { entities: object }) => Object.values(world.entities)[0];

it('guardar y cargar devuelve exactamente lo mismo', () => {
  const world = withAllParts();
  expect(parseLab(serializeLab(world, 123))).toEqual({ app: 'the-lab', savedAt: 123, world });
});

it('rechaza archivos dañados o ajenos con un mensaje', () => {
  expect(() => parseLab('hola')).toThrow('no es JSON');
  expect(() => parseLab('{"app":"otra"}')).toThrow('no es de THE LAB');
  expect(tamper((w) => (w.id = '../../x'))).toThrow('identificador');
  expect(tamper((w) => (first(w).transform.position = [0, null, 0]))).toThrow('posición');
  expect(tamper((w) => (first(w).type = 'nave.espacial'))).toThrow('nave.espacial');
  expect(tamper((w) => (w.schemaVersion = CURRENT_VERSION + 1))).toThrow('más nueva');
});

it('completa los parámetros que falten y respeta los límites', () => {
  const { world } = tamper((w) => (first(w).params = { width: 1e9 }))();
  expect(first(world).params).toEqual({ width: 20, height: 1, depth: 1 });
});

it('abre laboratorios de la versión 1', () => {
  const { world } = tamper((w) => {
    w.schemaVersion = 1;
    for (const entity of Object.values<{ anchored?: boolean }>(w.entities)) delete entity.anchored;
  })();
  expect(world.schemaVersion).toBe(CURRENT_VERSION);
  expect(first(world).anchored).toBe(false);
});
