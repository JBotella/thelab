import { describe, expect, it } from 'vitest';
import { quatFromEuler, rotate, type Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { carriedBy } from './carrying';
import { beginEdit, cancelEdit, createHistory, preview } from './history';
import { dropPieces, placePart } from './mounting';
import type { SurfaceHit } from './placement';

const GRID = { yaw: 0, grid: 0.25 };
const make = (type: string, position: Vec3, options: EntityOptions = {}) =>
  createEntity(type, { ...options, transform: { position, ...options.transform } });
const on = (target: EntityRecord | null, point: Vec3, normal: Vec3 = [0, 1, 0]): SurfaceHit => ({
  target,
  point,
  normal,
});
const worldOf = (
  entities: EntityRecord[],
  connections: (ConnectionRecord | null)[] = [],
): WorldDocument => ({
  schemaVersion: 5,
  id: 'test',
  name: 'test',
  simulation: { gravity: [0, -9.81, 0] },
  running: [],
  controls: {},
  programs: {},
  entities: Object.fromEntries(entities.map((e) => [e.id, e])),
  connections: Object.fromEntries(connections.flatMap((c) => (c ? [[c.id, c]] : []))),
});
const links = (world: WorldDocument) => Object.values(world.connections);
const at = (world: WorldDocument, { id }: EntityRecord) => world.entities[id]!.transform.position;
const expectVec = (actual: Vec3, expected: Vec3) =>
  actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!, 5));

describe('soltar piezas agarradas', () => {
  const axle = placePart(make('mechanics.axle', [0, 0, 0]), on(null, [0, 0, 0]), GRID, []);
  const gear = placePart(
    make('mechanics.gear', [0, 0, 0]),
    on(axle.entity, [0.05, 0.5, 0], [1, 0, 0]),
    GRID,
    [],
  );
  const machine = worldOf([axle.entity, gear.entity], [axle.connection, gear.connection]);

  it('una pieza tumbada se apoya en otra sin enderezarse', () => {
    const lying = make('primitive.bar', [0, 1, 0], {
      transform: { rotation: quatFromEuler(0, 0, Math.PI / 2) },
    });
    const box = make('primitive.box', [3, 0.5, 0]);
    const moved = dropPieces(worldOf([lying, box]), lying.id, [lying.id], on(box, [3, 1, 0]), GRID);
    const { rotation, position } = moved.entities[lying.id]!.transform;
    expectVec(rotate(rotation, [0, 1, 0]), rotate(lying.transform.rotation, [0, 1, 0]));
    expect(position[1]).toBeGreaterThan(1);
    expect(links(moved)).toHaveLength(0);
  });

  it('el engranaje de un eje pasa al suelo, y vuelve al eje', () => {
    const { id } = gear.entity;
    const down = dropPieces(machine, id, [id], on(null, [2, 0, 1]), GRID);
    expect(links(down)).toHaveLength(2);
    expect(links(down)).toContainEqual(expect.objectContaining({ kind: 'hinge', a: id, b: null }));
    expectVec(at(down, gear.entity), [2, 0.055, 1]);
    const back = dropPieces(down, id, [id], on(axle.entity, [0, 0.5, 0.05], [0, 0, 1]), GRID);
    expect(links(back)).toContainEqual(
      expect.objectContaining({ kind: 'weld', a: id, b: axle.entity.id }),
    );
  });

  it('soltarlo donde estaba conserva su unión', () => {
    const { id } = gear.entity;
    const same = dropPieces(machine, id, [id], on(axle.entity, [0.05, 0.5, 0], [1, 0, 0]), GRID);
    expect(links(same)).toEqual(links(machine));
    expectVec(at(same, gear.entity), at(machine, gear.entity));
  });

  it('el eje se lleva lo que tiene montado', () => {
    const { id } = axle.entity;
    expect(carriedBy(machine, [id])).toEqual(new Set([id, gear.entity.id]));
    const moved = dropPieces(machine, id, [id], on(null, [3, 0, 1]), GRID);
    const [x, , z] = at(moved, gear.entity);
    expect(x).toBeCloseTo(3);
    expect(z).toBeCloseTo(1);
    expect(at(moved, gear.entity)[1]).toBeCloseTo(at(machine, gear.entity)[1]);
    expect(links(moved)).toHaveLength(2);
  });

  it('un grupo se apoya entero, sin hundirse ni deshacerse', () => {
    const low = make('primitive.box', [0, 0.5, 0]);
    const high = make('primitive.box', [0, 1.5, 0]);
    const spring = createConnection('spring', low.id, high.id);
    const ids = [low.id, high.id];
    const moved = dropPieces(worldOf([low, high], [spring]), high.id, ids, on(null, [4, 0, 0]), {
      yaw: 0,
      grid: null,
    });
    expectVec(at(moved, low), [4, 0.5, 0]);
    expectVec(at(moved, high), [4, 1.5, 0]);
    expect(links(moved)).toEqual([spring]);
  });

  it('cancelar deja todo como estaba', () => {
    const { id } = gear.entity;
    const started = beginEdit(createHistory(machine));
    const dragged = preview(started, dropPieces(machine, id, [id], on(null, [2, 0, 1]), GRID));
    expect(cancelEdit(dragged)).toEqual(createHistory(machine));
  });
});
