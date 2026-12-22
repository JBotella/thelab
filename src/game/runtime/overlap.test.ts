import { afterEach, expect, it } from 'vitest';
import { quatFromEuler, type Quat, type Vec3 } from '@/core/math';
import { placePart } from '@/editor/mounting';
import { createEntity } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from './GameRuntime';

let runtime: GameRuntime;
afterEach(() => runtime.dispose());

const box = (position: Vec3): EntityRecord =>
  createEntity('primitive.box', { transform: { position } });

async function start(entities: EntityRecord[]) {
  runtime = await GameRuntime.create(createWorkshop(), {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: {},
  });
  runtime.advance(1 / 60, { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 });
}

it('una pieza no puede meterse en otra, pero sí apoyarse o tocarla', async () => {
  const below = box([0, 0.5, 0]);
  await start([below]);
  expect(runtime.overlapOf([box([0.5, 0.5, 0])], [])).toEqual({ id: below.id });
  expect(runtime.overlapOf([box([0, 1.5, 0])], [])).toBeNull();
  expect(runtime.overlapOf([box([1, 0.5, 0])], [])).toBeNull();
  // Ni en el suelo ni en la pared.
  expect(runtime.overlapOf([box([0, 0.3, 0.8])], [])).not.toBeNull();
  expect(runtime.overlapOf([box([3, 0.3, 3])], [])).toEqual({ id: null });
  expect(runtime.overlapOf([box([11.8, 0.5, 0])], [])).toEqual({ id: null });
});

it('lo que está unido se cruza: una rueda en su eje, y los dientes de dos engranajes', async () => {
  const axle = createEntity('mechanics.axle', {
    anchored: true,
    transform: { position: [0, 0.5, 0] },
  });
  await start([axle]);
  const placed = placePart(
    createEntity('mechanics.gear'),
    { target: axle, point: [0, 0.6, 0], normal: [0, 1, 0] },
    { yaw: 0, grid: null },
    [axle],
  );
  expect(runtime.overlapOf([placed.entity], [placed.connection!])).toBeNull();

  const gear = placed.entity;
  await start([axle, gear]);
  const { teeth, module } = gear.params as { teeth: number; module: number };
  const [x, y, z] = gear.transform.position;
  const beside = (rotation: Quat) => ({
    ...gear,
    id: 'otra',
    transform: { rotation, position: [x + teeth * module, y, z] as Vec3 },
  });
  // Engranado, cada diente cabe en su hueco; diente contra diente, no.
  const inGaps = quatFromEuler(0, Math.PI + Math.PI / teeth, 0);
  expect(runtime.overlapOf([beside(inGaps)], [])).toBeNull();
  expect(runtime.overlapOf([beside(quatFromEuler(0, Math.PI, 0))], [])).toEqual({ id: gear.id });
  const inside = {
    ...beside(inGaps),
    transform: { ...beside(inGaps).transform, position: [x + teeth * module * 0.6, y, z] as Vec3 },
  };
  expect(runtime.overlapOf([inside], [])).toEqual({ id: gear.id });
});
