import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { boundsOf } from '@/core/geometry';
import { quatFromEuler, type Vec3 } from '@/core/math';
import { createConnection } from '@/entities/connections';
import { createEntity, getEntityShapes } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { BASEMENT, atDoor, HALF_D, HALF_W, ROOM, SIDE_ROOMS } from '@/game/level/dimensions';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { addCopyOf, beginDrag, commitEntities, endDrag, previewMove } from '@/state/editorActions';
import { setRoom } from '@/state/solidRoom';
import { useWorldStore } from '@/state/worldStore';
import { GameRuntime } from './GameRuntime';

let runtime: GameRuntime;
const box = (position: Vec3) =>
  createEntity('primitive.box', {
    transform: { position },
    params: { width: 0.4, height: 0.4, depth: 0.4 },
  });
const now = (id: string) => useWorldStore.getState().world.entities[id]!;
const spaceOf = (piece: EntityRecord) => boundsOf(getEntityShapes(piece), piece.transform);
const moveTo = (piece: EntityRecord, position: Vec3) => {
  commitEntities([{ ...now(piece.id), transform: { ...now(piece.id).transform, position } }]);
  return spaceOf(now(piece.id));
};

beforeAll(async () => {
  runtime = await GameRuntime.create(createWorkshop(), {
    ...createStarterWorld(),
    entities: {},
    connections: {},
  });
  runtime.advance(1 / 30, { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 });
  setRoom((pieces) => runtime.pushOut(pieces));
});
afterAll(() => {
  setRoom(null);
  runtime.dispose();
});

const START: Vec3 = [4, 1, 3];
let piece: EntityRecord;
beforeEach(() => {
  piece = box(START);
  const world = { ...createStarterWorld(), entities: { [piece.id]: piece }, connections: {} };
  useWorldStore.setState({ world, editBase: null });
});
afterEach(() => endDrag());

it.each([0.1, -0.1, -0.4])('en el suelo, a %f m de altura, se queda apoyada', (y) => {
  expect(moveTo(piece, [4, y, 3]).min[1]).toBeCloseTo(0, 2);
});

it('a 3 m bajo el suelo sube a él, salvo si ahí está el sótano', () => {
  expect(moveTo(piece, [16, -3, 3]).min[1]).toBeCloseTo(0, 2);
  // Debajo de la mitad sur de la nave también hay sala.
  expect(moveTo(piece, [4, -3, 3]).min[1]).toBeLessThan(-3);
  expect(moveTo(piece, [4, BASEMENT.floor - 0.1, 3]).min[1]).toBeCloseTo(BASEMENT.floor, 2);
});

it('no se mete en las paredes ni en el techo', () => {
  expect(moveTo(piece, [HALF_W, 1.5, 1.5]).max[0]).toBeLessThan(HALF_W + 0.004);
  expect(moveTo(piece, [-HALF_W, 1.5, 3]).min[0]).toBeGreaterThan(-HALF_W - 0.004);
  expect(moveTo(piece, [0, 1.5, HALF_D]).max[2]).toBeLessThan(HALF_D + 0.004);
  expect(moveTo(piece, [0, ROOM.height, 0]).max[1]).toBeLessThan(ROOM.height + 0.004);
});

it('no se puede sacar del laboratorio', () => {
  const { transform } = piece;
  moveTo(piece, [0, 30, 0]);
  moveTo(piece, [200, 1, 0]);
  expect(now(piece.id).transform).toEqual(transform);
});

it('sin tocar nada se queda exactamente donde se pone, también en las salas', () => {
  for (const room of SIDE_ROOMS) {
    const place = atDoor(room, 2, 1.2);
    moveTo(piece, place);
    expect(now(piece.id).transform.position).toEqual(place);
  }
});

it('al girarla o agrandarla en el suelo, sube lo justo', () => {
  moveTo(piece, [4, 0.2, 3]);
  const tilted = { position: [4, 0.2, 3] as Vec3, rotation: quatFromEuler(0, 0, Math.PI / 4) };
  commitEntities([{ ...now(piece.id), transform: tilted }]);
  expect(spaceOf(now(piece.id)).min[1]).toBeCloseTo(0, 2);
  expect(now(piece.id).transform.position[1]).toBeCloseTo(0.2 * Math.SQRT2, 2);
  commitEntities([{ ...now(piece.id), params: { ...piece.params, height: 2 } }]);
  expect(spaceOf(now(piece.id)).min[1]).toBeCloseTo(0, 2);
});

it('con las flechas también se detiene en el suelo', () => {
  beginDrag();
  previewMove({ ...piece, transform: { ...piece.transform, position: [4, -0.5, 3] } }, null);
  expect(spaceOf(now(piece.id)).min[1]).toBeCloseTo(0, 2);
});

it('si apartarla la separaría de lo que la sujeta, no se mueve', () => {
  const holder = box([4, 1.4, 3]);
  const { world } = useWorldStore.getState();
  const weld = createConnection('weld', piece.id, holder.id);
  useWorldStore.setState({
    world: {
      ...world,
      entities: { ...world.entities, [holder.id]: holder },
      connections: { [weld.id]: weld },
    },
  });
  moveTo(piece, [4, -0.1, 3]);
  expect(now(piece.id).transform.position).toEqual(START);
});

it('al duplicar junto a una pared, la copia no se mete en ella', () => {
  const copy = box([HALF_W - 0.1, 1.5, 1.5]);
  addCopyOf({ entities: [copy], connections: [], controls: {}, programs: {} });
  const added = Object.values(useWorldStore.getState().world.entities).filter(
    ({ id }) => id !== piece.id,
  );
  expect(added).toHaveLength(1);
  expect(spaceOf(added[0]!).max[0]).toBeLessThan(HALF_W + 0.004);
});
