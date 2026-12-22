import { describe, expect, it } from 'vitest';
import { boundsOf } from '@/core/geometry';
import { anglesFromQuat, quatFromAngles, quatFromEuler, type Vec3 } from '@/core/math';
import { duplicate, fragmentOf } from './fragment';
import { createConnection } from '@/entities/connections';
import { DEFAULT_PROGRAM } from '@/entities/program';
import { createEntity, getEntityShapes, getPart } from '@/entities/registry';
import type { WorldDocument } from '@/entities/types';
import {
  beginEdit,
  commit,
  createHistory,
  endEdit,
  preview,
  redo,
  undo,
  withEntities,
  withoutEntities,
} from './history';
import { placeOnSurface } from './placement';
import { entityBounds, resizeEntity, rotateEntities, scaleEntity, snapMove } from './transform';

const UP: Vec3 = [0, 1, 0];
const box = (position: Vec3, size = 1) =>
  createEntity('primitive.box', {
    transform: { position },
    params: { width: size, height: size, depth: size },
  });
const shapesOf = (type: string) => getEntityShapes(createEntity(type));
const expectVec = (actual: readonly number[], expected: readonly number[]) =>
  expected.forEach((value, i) => expect(actual[i]).toBeCloseTo(value, 5));

it('un giro vertical solo cambia el ángulo Y', () => {
  for (const yaw of [0.5, 2, -3]) {
    expectVec(anglesFromQuat(quatFromEuler(0, yaw, 0)), [0, yaw, 0]);
  }
});

it('ángulos y cuaternión son inversos', () => {
  for (const angles of [
    [0.3, -0.7, 1.2],
    [-2, 1.1, 3],
    [Math.PI / 2, 0.4, 0],
    [-Math.PI / 2, 2, 1],
  ] as Vec3[]) {
    const q = quatFromAngles(angles);
    const back = quatFromAngles(anglesFromQuat(q));
    const sameRotation = Math.abs(q.reduce((sum, value, i) => sum + value * back[i]!, 0));
    expect(sameRotation).toBeCloseTo(1, 6);
  }
});

describe('colocación', () => {
  it('apoya cada primitiva sobre el suelo con los bordes en la cuadrícula', () => {
    for (const type of ['box', 'sphere', 'cylinder', 'cone']) {
      const shapes = shapesOf(`primitive.${type}`);
      const hit = { point: [1.37, 0, -2.21] as Vec3, normal: UP, target: null };
      const { min } = boundsOf(shapes, placeOnSurface(shapes, hit, { yaw: 0, grid: 0.5 }));
      expectVec(min, [1, 0, -2.5]);
    }
  });

  it('en una pared, la pieza queda delante y no dentro', () => {
    const shapes = shapesOf('primitive.box');
    const hit = { point: [0.2, 2, -8] as Vec3, normal: [0, 0, 1] as Vec3, target: null };
    expect(placeOnSurface(shapes, hit, { yaw: 0, grid: 0.25 }).position[2]).toBeCloseTo(-7.5);
  });

  it('hereda el giro de la pieza sobre la que se coloca y queda enrasada', () => {
    const target = createEntity('primitive.box', {
      transform: { position: [3, 0.5, 1], rotation: quatFromEuler(0, 0.6, 0) },
    });
    const hit = { point: [3.05, 1, 1.02] as Vec3, normal: UP, target };
    const placed = placeOnSurface(shapesOf('primitive.box'), hit, { yaw: 0, grid: 0.5 });
    expectVec(placed.position, [3, 1.5, 1]);
    expectVec(placed.rotation, target.transform.rotation);
  });

  it('sobre una superficie inclinada, la esfera toca sin hundirse ni flotar', () => {
    const normal: Vec3 = [0.6, 0.8, 0];
    const hit = { point: [0, 0, 0] as Vec3, normal, target: null };
    const { position } = placeOnSurface(shapesOf('primitive.sphere'), hit, { yaw: 0, grid: 0.5 });
    expectVec(position, [0.3, 0.4, 0]);
  });
});

describe('transformaciones', () => {
  it('mover con cuadrícula ajusta el borde solo en los ejes desplazados', () => {
    const entity = box([0.13, 0.5, 0.29]);
    const delta = snapMove([entity], [0.9, 0, 0], 0.5);
    expect(entity.transform.position[0] + delta[0] - 0.5).toBeCloseTo(0.5);
    expect(delta[2]).toBe(0);
  });

  it('escalar cambia las dimensiones reales y conserva la base', () => {
    const scaled = scaleEntity(box([0, 0.5, 0]), [1, 1.9, 1], 0.5);
    expect(scaled.params).toEqual({ width: 1, height: 2, depth: 1 });
    expect(entityBounds(scaled).min[1]).toBeCloseTo(0);
  });

  it('la cuadrícula ajusta el diámetro de las piezas redondas', () => {
    const cylinder = createEntity('primitive.cylinder');
    const { params } = scaleEntity(cylinder, [1.4, 1, 1], 0.5);
    expect(params.radius! * 2).toBeCloseTo(1.5);
    expect(params.height).toBe(1);
  });

  it('respeta los límites del componente', () => {
    const { min, max } = getPart('primitive.box').params[0]!;
    expect(resizeEntity(box([0, 0, 0]), { width: 999 }).params.width).toBe(max);
    expect(resizeEntity(box([0, 0, 0]), { width: -5 }).params.width).toBe(min);
  });

  it('girar un grupo lo hace alrededor de su pivote', () => {
    const turned = rotateEntities([box([1, 0, 0])], [0, 0, 0], quatFromEuler(0, Math.PI / 2, 0));
    expectVec(turned[0]!.transform.position, [0, 0, -1]);
  });

  it('duplicar crea identidades nuevas junto al original', () => {
    const originals = [box([0, 0.5, 0]), box([1, 0.5, 0])];
    const link = createConnection('hinge', originals[0]!.id, originals[1]!.id);
    const toOutside = createConnection('weld', originals[0]!.id, 'otra');
    const {
      entities: copies,
      connections,
      controls,
      programs,
    } = duplicate(
      fragmentOf(
        {
          entities: Object.fromEntries(originals.map((e) => [e.id, e])),
          connections: { [link.id]: link, [toOutside.id]: toOutside },
          controls: { [originals[0]!.id]: 5, otra: 3 },
          programs: { [originals[1]!.id]: DEFAULT_PROGRAM },
        },
        originals.map(({ id }) => id),
      ),
    );
    expect(programs).toEqual({ [copies[1]!.id]: DEFAULT_PROGRAM });
    expect(controls).toEqual({ [copies[0]!.id]: 5 });
    expect(new Set([...originals, ...copies].map((e) => e.id)).size).toBe(4);
    expectVec(copies[0]!.transform.position, [2, 0.5, 0]);
    // Solo se copia la unión entre las dos piezas duplicadas.
    expect(connections).toHaveLength(1);
    expect(connections[0]).toMatchObject({ kind: 'hinge', a: copies[0]!.id, b: copies[1]!.id });
  });
});

describe('historial', () => {
  const empty: WorldDocument = {
    schemaVersion: 8,
    connections: {},
    running: [],
    controls: {},
    programs: {},
    id: 'test',
    name: 'test',
    simulation: { gravity: [0, -9.81, 0] },
    entities: {},
  };
  const a = box([0, 0, 0]);

  it('deshace y rehace, y un cambio nuevo descarta lo rehacible', () => {
    const added = commit(createHistory(empty), withEntities(empty, [a]));
    const removed = commit(added, withoutEntities(added.world, [a.id]));
    expect(removed.world.entities).toEqual({});
    const undone = undo(removed);
    expect(undone.world.entities[a.id]).toBe(a);
    expect(redo(undone).world).toBe(removed.world);
    expect(commit(undone, empty).future).toEqual([]);
    expect(undo(undo(undone)).world).toBe(empty);
  });

  it('un arrastre entero es un solo paso, y sin cambios no cuenta', () => {
    let history = beginEdit(createHistory(withEntities(empty, [a])));
    for (let x = 1; x <= 5; x++) {
      const moved = { ...a, transform: { ...a.transform, position: [x, 0, 0] as Vec3 } };
      history = preview(history, withEntities(history.world, [moved]));
    }
    history = endEdit(history);
    expect(history.past).toHaveLength(1);
    expect(undo(history).world.entities[a.id]).toBe(a);
    expect(endEdit(beginEdit(history)).past).toHaveLength(1);
  });
});
