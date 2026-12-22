import { beforeEach, expect, it } from 'vitest';
import { quatFromEuler, type Vec3 } from '@/core/math';
import type { Point2 } from '@/core/outline';
import { createConnection } from '@/entities/connections';
import { getEntityMass } from '@/entities/mass';
import { createEntity, getEntityShapes } from '@/entities/registry';
import { boundsOf } from '@/core/geometry';
import { DEFAULT_SKETCH, parseSketch, sketchOf, type Sketch } from '@/entities/sketch';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from '@/game/runtime/GameRuntime';
import { parseLab, serializeLab } from '@/persistence/format';
import { createHistory } from '@/editor/history';
import { togglePlacing } from './editorActions';
import { useEditorStore } from './editorStore';
import { findPlaceable } from './placeables';
import { DRAWN, editSketch, finishSketch } from './sketch';
import { useWorldStore } from './worldStore';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };

const plate: Sketch = {
  outline: [
    [0, 0],
    [0.4, 0],
    [0.4, 0.2],
    [0, 0.2],
  ],
  holes: [{ center: [0.1, 0.1], radius: 0.05 }],
};

const worldWith = (...pieces: EntityRecord[]): WorldDocument => ({
  ...createStarterWorld(),
  entities: Object.fromEntries(pieces.map((piece) => [piece.id, piece])),
  connections: {},
});
const world = () => useWorldStore.getState().world;

beforeEach(() => {
  useWorldStore.setState(createHistory(worldWith()));
  useEditorStore.setState({ sketching: null, placing: null, selection: [] });
});

const draw = (sketch: Sketch, height = 0.1) => {
  togglePlacing('custom.profile');
  expect(useEditorStore.getState().sketching).toBe('');
  finishSketch(sketch, height);
  expect(useEditorStore.getState()).toMatchObject({ sketching: null, placing: DRAWN });
  return findPlaceable(DRAWN)!.build().entities[0]!;
};

it('lo dibujado sale con sus medidas y su masa, y sigue al ratón', () => {
  const piece = draw(plate, 0.02);
  const { min, max } = boundsOf(getEntityShapes(piece));
  expect(max.map((n, i) => n - min[i]!)).toEqual([
    expect.closeTo(0.4),
    expect.closeTo(0.02),
    expect.closeTo(0.2),
  ]);
  const steel = createEntity('primitive.box', {
    params: { width: 0.4, height: 0.02, depth: 0.2 },
    materialId: 'steel',
  });
  const hole = createEntity('primitive.cylinder', {
    params: { radius: 0.05, height: 0.02 },
    materialId: 'steel',
  });
  const expected = getEntityMass(steel) - getEntityMass(hole);
  expect(getEntityMass(piece) / expected).toBeCloseTo(1, 1);
});

it('se guarda y se vuelve a abrir igual; un dibujo dañado no estropea el laboratorio', () => {
  const piece = draw(plate);
  const text = serializeLab(worldWith(piece), 0);
  expect(parseLab(text).world.entities[piece.id]).toEqual(piece);
  const broken = JSON.parse(text) as { world: { entities: Record<string, EntityRecord> } };
  Object.assign(broken.world.entities[piece.id]!.params, { x1: -0.5, z1: -0.5 });
  const { params } = parseLab(JSON.stringify(broken)).world.entities[piece.id]!;
  expect(params.x0).toBeUndefined();
  expect(sketchOf({ ...params, width: 0.5, depth: 0.5 })).toEqual(DEFAULT_SKETCH);
  expect(parseSketch({ x0: 'a', nada: 1 })).toEqual({});
});

it('al cambiar el dibujo, lo que no se toca se queda donde estaba', () => {
  const piece: EntityRecord = {
    ...draw(plate),
    transform: { position: [2, 0.05, 3], rotation: quatFromEuler(0, Math.PI / 2, 0) },
  };
  const hinge = createConnection('hinge', piece.id, null, { anchorA: [-0.1, 0, 0] });
  const links = { [hinge.id]: hinge };
  useWorldStore.setState(createHistory({ ...worldWith(piece), connections: links }));
  const before = boundsOf(getEntityShapes(piece), piece.transform);
  const { outline, holes } = sketchOf(piece.params);
  editSketch(piece.id);
  // Se alarga hacia un lado y engorda.
  finishSketch({ outline: outline.map(([x, z]): Point2 => [x > 0 ? x + 0.2 : x, z]), holes }, 0.3);
  const changed = world().entities[piece.id]!;
  const after = boundsOf(getEntityShapes(changed), changed.transform);
  expect(after.min[1]).toBeCloseTo(before.min[1]);
  expect(after.max[1]).toBeCloseTo(before.max[1] + 0.2);
  expect(after.max[2]).toBeCloseTo(before.max[2]);
  expect(after.min[2]).toBeCloseTo(before.min[2] - 0.2);
  const [old] = sketchOf(piece.params).holes;
  const [moved] = sketchOf(changed.params).holes;
  expect(moved!.radius).toBeCloseTo(old!.radius);
  // La bisagra sigue pasando por el agujero.
  const { anchorA } = world().connections[hinge.id]!;
  expect([anchorA[0], anchorA[2]]).toEqual(moved!.center.map((n) => expect.closeTo(n)));
});

const play = async (...pieces: EntityRecord[]) => {
  const game = await GameRuntime.create(createWorkshop(), worldWith(...pieces));
  game.setPhase('running');
  for (let i = 0; i < 180; i++) game.advance(1 / 60, STILL);
  const poses = pieces.map(({ id }) => game.poseOf(id)!);
  game.dispose();
  return poses;
};

it('por un agujero cabe lo que es más estrecho que él', async () => {
  const ring: Sketch = {
    outline: [
      [-0.3, -0.3],
      [0.3, -0.3],
      [0.3, 0.3],
      [-0.3, 0.3],
    ],
    holes: [{ center: [0, 0], radius: 0.15 }],
  };
  const table = { ...draw(ring), anchored: true };
  const at = (position: Vec3) => ({ position });
  const lifted = { ...table, transform: { ...table.transform, position: [6, 1, 4] as Vec3 } };
  const ball = (radius: number) =>
    createEntity('primitive.sphere', { params: { radius }, transform: at([6, 1.4, 4]) });
  const [, small] = await play(lifted, ball(0.1));
  const [, big] = await play(lifted, ball(0.2));
  expect(small!.position[1]).toBeLessThan(0.3);
  expect(big!.position[1]).toBeGreaterThan(1.1);
});

it('de pie, vuelca si su centro de gravedad se sale del pie, como dice la ficha', async () => {
  /** Un brazo largo arriba, hacia la derecha, y un pie de esa longitud abajo. */
  const crane = (foot: number): Sketch => ({
    outline: [
      [0, -0.5],
      [0.6, -0.5],
      [0.6, -0.35],
      [0.1, -0.35],
      [0.1, 0.4],
      [foot, 0.4],
      [foot, 0.5],
      [0, 0.5],
    ],
    holes: [],
  });
  const tilt = async (foot: number) => {
    const piece = draw(crane(foot), 0.2);
    const standing = {
      ...piece,
      transform: { position: [6, 0.5, 4] as Vec3, rotation: quatFromEuler(Math.PI / 2, 0, 0) },
    };
    const [pose] = await play(standing);
    return pose!.position[1];
  };
  expect(await tilt(0.15)).toBeLessThan(0.4);
  expect(await tilt(0.6)).toBeCloseTo(0.5, 1);
});
