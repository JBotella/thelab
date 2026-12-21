import { expect, it } from 'vitest';
import { quatFromEuler, type Vec3 } from '@/core/math';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { parseLab, serializeLab } from '@/persistence/format';
import { cloneFragment, fragmentOf } from './fragment';
import { withConnections, withoutEntities } from './history';
import { linkPoints, throughPulley, type LinkPoint } from './linking';

const SIDEWAYS = quatFromEuler(Math.PI / 2, 0, 0);
const piece = (type: string, position: Vec3) =>
  createEntity(type, { transform: { position, rotation: SIDEWAYS } });
const at = (entity: EntityRecord | null, point: Vec3 = [0, 0, 0]): LinkPoint => ({
  entity: entity?.id ?? null,
  point,
  normal: [0, 1, 0],
});

const drum = piece('mechanics.drum', [0, 3, 0]);
const top = piece('mechanics.pulley', [2, 4, 0]);
const block = piece('mechanics.pulley', [2, 1, 0]);
const hook = createEntity('mechanics.hook', { transform: { position: [2, 0.5, 0] } });
const entities = Object.fromEntries([drum, top, block, hook].map((e) => [e.id, e]));

/** Del tambor, por las dos poleas, hasta el gancho. */
function tie() {
  let start = at(drum);
  for (const pulley of [top, block]) start = throughPulley(start, at(pulley), entities)!;
  const result = linkPoints('rope', start, at(hook, [0, 0.1, 0]), { entities, connections: {} });
  if (!('connection' in result)) throw new Error('no se ató');
  return result.connection;
}

it('una cuerda sigue mientras se pulsan poleas, y acaba en lo demás', () => {
  const start = throughPulley(at(drum), at(top), entities)!;
  expect(start.route).toEqual([top.id]);
  // La misma polea dos veces, o algo que no es una polea, la acaban.
  expect(throughPulley(start, at(top), entities)).toBeNull();
  expect(throughPulley(start, at(hook), entities)).toBeNull();
  expect(tie()).toMatchObject({ kind: 'rope', a: drum.id, b: hook.id, route: [top.id, block.id] });
});

it('atada al techo, el techo va al final y el camino se da la vuelta', () => {
  const start = throughPulley(at(null, [0, 5, 0]), at(top), entities)!;
  const result = linkPoints('rope', start, at(hook), { entities, connections: {} });
  expect(result).toMatchObject({
    connection: { a: hook.id, b: null, anchorB: [0, 5, 0], route: [top.id] },
  });
});

it('se guarda, se copia con sus poleas y se va si se quita una', () => {
  const rope = tie();
  const empty: WorldDocument = {
    schemaVersion: 5,
    id: 'cuerdas',
    name: 'Cuerdas',
    simulation: { gravity: [0, -9.81, 0] },
    entities,
    connections: {},
    running: [],
    controls: {},
    programs: {},
  };
  const world: WorldDocument = withConnections(empty, [rope]);
  expect(parseLab(serializeLab(world, 1)).world.connections[rope.id]).toEqual(rope);

  const copy = cloneFragment(fragmentOf(world, Object.keys(entities)));
  const [copied] = copy.connections;
  const names = new Map(Object.keys(entities).map((id, i) => [id, copy.entities[i]!.id]));
  expect(copied!.route).toEqual([names.get(top.id), names.get(block.id)]);
  // Sin una de sus poleas no se copia, y al quitarla del mundo desaparece.
  expect(fragmentOf(world, [drum.id, hook.id]).connections).toEqual([]);
  expect(withoutEntities(world, [block.id]).connections).toEqual({});
});
