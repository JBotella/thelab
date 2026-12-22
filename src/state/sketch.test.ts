import { triangleOf } from '@/core/lens';
import { placePart } from '@/editor/mounting';
import { crossShape } from '@/systems/optics/surfaces';
import { beforeEach, describe, expect, it } from 'vitest';
import { quatFromEuler, type Vec3 } from '@/core/math';
import type { Point2 } from '@/core/outline';
import { createConnection } from '@/entities/connections';
import { getEntityMass } from '@/entities/mass';
import { createEntity, getEntityShapes } from '@/entities/registry';
import { boundsOf } from '@/core/geometry';
import {
  DEFAULT_SKETCH,
  parseSketch,
  sketchFlaw,
  sketchOf,
  type Sketch,
  type SketchKind,
} from '@/entities/sketch';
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

const corners = (...points: Point2[]) => points.map((at) => ({ at }));

const plate: Sketch = {
  corners: corners([0, 0], [0.4, 0], [0.4, 0.2], [0, 0.2]),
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

const draw = (sketch: Sketch, height = 0.1, kind: SketchKind = 'profile') => {
  const type = `custom.${kind}`;
  togglePlacing(type);
  expect(useEditorStore.getState().sketching).toEqual({ type, id: null });
  finishSketch(sketch, { height });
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
  expect(
    sketchOf({ ...params, width: 0.5, depth: 0.5 }, 'profile').corners.map(({ at }) => at),
  ).toEqual(DEFAULT_SKETCH.profile.corners.map(({ at }) => at.map((n) => expect.closeTo(n))));
  expect(parseSketch({ x0: 'a', nada: 1 }, 'profile')).toEqual({});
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
  const drawing = sketchOf(piece.params, 'profile');
  editSketch(piece);
  // Se alarga hacia un lado y engorda.
  const longer = drawing.corners.map(({ at: [x, z] }) => ({
    at: [x > 0 ? x + 0.2 : x, z] as Point2,
  }));
  finishSketch({ ...drawing, corners: longer }, { height: 0.3 });
  const changed = world().entities[piece.id]!;
  const after = boundsOf(getEntityShapes(changed), changed.transform);
  expect(after.min[1]).toBeCloseTo(before.min[1]);
  expect(after.max[1]).toBeCloseTo(before.max[1] + 0.2);
  expect(after.max[2]).toBeCloseTo(before.max[2]);
  expect(after.min[2]).toBeCloseTo(before.min[2] - 0.2);
  const [old] = sketchOf(piece.params, 'profile').holes;
  const [moved] = sketchOf(changed.params, 'profile').holes;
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
    corners: corners([-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]),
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
    corners: corners(
      [0, -0.5],
      [0.6, -0.5],
      [0.6, -0.35],
      [0.1, -0.35],
      [0.1, 0.4],
      [foot, 0.4],
      [foot, 0.5],
      [0, 0.5],
    ),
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

it('con un agujero para el eje se monta en un motor y gira con él, centrada en el agujero', async () => {
  const cam: Sketch = {
    corners: corners([-0.1, -0.1], [0.5, -0.1], [0.5, 0.1], [-0.1, 0.1]),
    holes: [{ center: [0, 0], radius: 0.04 }],
    hub: true,
  };
  const motor = createEntity('motor.electric', {
    anchored: true,
    transform: { position: [6, 0.5, 4] },
  });
  const hit = { target: motor, point: [6, 1, 4] as Vec3, normal: [0, 1, 0] as Vec3 };
  const { entity, connection } = placePart(draw(cam, 0.05), hit, { yaw: 0, grid: 0.05 }, [motor]);
  expect(connection).toMatchObject({ kind: 'hinge', b: motor.id });
  expect(entity.transform.position[0]).toBeCloseTo(6);
  expect(boundsOf(getEntityShapes(entity)).max[0]).toBeCloseTo(0.5);
  // En un eje, solo se ensarta si tiene su agujero.
  const axle = createEntity('mechanics.axle', { transform: { position: [6, 0.5, 4] } });
  const on = (hub: boolean) =>
    placePart(draw({ ...cam, hub }), { ...hit, target: axle }, { yaw: 0, grid: 0.05 }, [axle]);
  expect(on(true).connection).toMatchObject({ kind: 'weld', b: axle.id });
  expect(on(false).connection).toBeNull();

  const world = { ...worldWith(motor, entity), connections: { [connection!.id]: connection! } };
  const game = await GameRuntime.create(createWorkshop(), { ...world, running: [motor.id] });
  let turned = 0;
  for (let i = 0; i < 120; i++) {
    game.advance(1 / 60, STILL);
    turned = Math.max(turned, Math.abs(game.outputSpin(motor.id)));
    expect(game.poseOf(entity.id)!.position[0]).toBeCloseTo(6, 1);
  }
  game.dispose();
  expect(turned).toBeGreaterThan(0.5);
});

it('el agujero del eje se puede cambiar de sitio sin que la pieza salga de él', () => {
  const rod: Sketch = {
    corners: corners([0, 0], [0.6, 0], [0.6, 0.2], [0, 0.2]),
    holes: [{ center: [0.1, 0.1], radius: 0.04 }],
    hub: true,
  };
  const piece = draw(rod);
  useWorldStore.setState(createHistory(worldWith(piece)));
  editSketch(piece);
  const drawing = sketchOf(piece.params, 'profile');
  finishSketch({ ...drawing, holes: [{ center: [0.4, 0], radius: 0.04 }] }, { height: 0.1 });
  const changed = world().entities[piece.id]!;
  expect(changed.transform.position).toEqual(piece.transform.position);
  expect(boundsOf(getEntityShapes(changed)).max[0]).toBeCloseTo(0.1);
});

it('las curvas se conservan al guardar, y se estiran con la pieza', () => {
  const pill: Sketch = {
    corners: [
      { at: [-0.2, 0.1], bulge: 0.5 },
      { at: [-0.2, -0.1] },
      { at: [0.2, -0.1], round: 0.05 },
      { at: [0.2, 0.1], round: 0.05 },
    ],
    holes: [],
  };
  const piece = draw(pill);
  expect(piece.params.width).toBeCloseTo(0.5);
  const loaded = parseLab(serializeLab(worldWith(piece), 0)).world.entities[piece.id]!;
  expect(loaded).toEqual(piece);
  const { corners: back } = sketchOf(loaded.params, 'profile');
  expect(back[0]!.bulge).toBe(0.5);
  expect(back[2]!.round).toBeCloseTo(0.05);
  const wide = { ...piece, params: { ...piece.params, width: 1 } };
  expect(getEntityMass(wide) / getEntityMass(piece)).toBeCloseTo(2);
});

describe('torno', () => {
  const wheel = (inner: number): Sketch => ({
    corners: corners([inner, -0.05], [0.2, -0.05], [0.2, 0.05], [inner, 0.05]),
    holes: [],
  });

  it('un rectángulo da un cilindro, y separado del eje, un tubo', () => {
    const solid = createEntity('primitive.cylinder', {
      params: { radius: 0.2, height: 0.1 },
      materialId: 'steel',
    });
    expect(getEntityMass(draw(wheel(0), 0.1, 'turned')) / getEntityMass(solid)).toBeCloseTo(1);
    const ring = getEntityMass(draw(wheel(0.1), 0.1, 'turned'));
    expect(ring / getEntityMass(solid)).toBeCloseTo(0.75);
  });

  it('por la rampa llega antes el disco macizo que el aro, como dice la ficha', async () => {
    const ramp = createEntity('primitive.ramp', {
      anchored: true,
      params: { width: 2, height: 0.8, depth: 4 },
      transform: { position: [6, 0.4, 3] },
    });
    // De canto: su eje, a lo ancho de la rampa.
    const rotation = quatFromEuler(0, 0, Math.PI / 2);
    const onTop = (inner: number, x: number): EntityRecord => ({
      ...draw(wheel(inner), 0.1, 'turned'),
      transform: { position: [x, 0.94, 1.3], rotation },
    });
    const [, disc, ring] = await play(ramp, onTop(0, 5.6), onTop(0.17, 6.4));
    expect(disc!.position[2] - 1.3).toBeGreaterThan((ring!.position[2] - 1.3) * 1.15);
    expect(ring!.position[2]).toBeGreaterThan(1.8);
  });

  it('un aro y un tubo ruedan por una cuesta de 5°, estén donde estén', async () => {
    const rotation = quatFromEuler(0, 0, Math.PI / 2);
    for (const x of [2.4, 4.4, 6.4]) {
      const ramp = createEntity('primitive.ramp', {
        anchored: true,
        params: { width: 2, height: 0.35, depth: 4 },
        transform: { position: [x, 0.175, 3] },
      });
      const top: Vec3 = [x, 0.5, 1.4];
      const ring = {
        ...draw(wheel(0.17), 0.1, 'turned'),
        transform: { position: [x - 0.4, top[1], top[2]] as Vec3, rotation },
      };
      const tube = createEntity('primitive.tube', {
        params: { radius: 0.2, height: 0.3 },
        transform: { position: [x + 0.4, top[1], top[2]], rotation },
      });
      for (const pose of (await play(ramp, ring, tube)).slice(1)) {
        expect(pose.position[2]).toBeGreaterThan(1.9);
      }
    }
  });

  it('no puede cruzar el eje', () => {
    expect(sketchFlaw(wheel(-0.1), 'turned')).toMatch('otro lado');
    expect(sketchFlaw(wheel(0), 'turned')).toBeNull();
  });
});

it.each(['profile', 'turned'] as const)('%s: de madera flota y de acero se hunde', async (kind) => {
  const block: Sketch = {
    corners: corners([0, -0.1], [0.15, -0.1], [0.15, 0.1], [0, 0.1]),
    holes: [],
  };
  const heights: number[] = [];
  for (const materialId of ['wood', 'steel'] as const) {
    const tank = createEntity('fluid.tank', {
      anchored: true,
      params: { radius: 0.6, fill: 80 },
      transform: { position: [6, 0.45, 4] },
    });
    const piece = {
      ...draw(block, 0.2, kind),
      materialId,
      transform: { position: [6, 0.75, 4] as Vec3, rotation: quatFromEuler(0, 0, 0) },
    };
    const [, pose] = await play(tank, piece);
    heights.push(pose!.position[1]);
  }
  expect(heights[0]).toBeGreaterThan(0.55);
  expect(heights[1]).toBeLessThan(0.2);
});

it('un triángulo dibujado desvía la luz igual que un prisma', () => {
  const side = 0.2;
  const outline = triangleOf(side).map(([x, z]): Point2 => [x, z]);
  const drawnPrism = { kind: 'extrusion', outline, holes: [], height: 0.1 } as const;
  const prism = { kind: 'prism', side, height: 0.1 } as const;
  for (const [from, direction] of [
    [
      [-1, 0.01, 0],
      [1, 0, 0],
    ],
    [
      [0.01, 0, 0],
      [0.6, 0, 0.8],
    ],
    [
      [0.01, 1, 0.01],
      [0, -1, 0],
    ],
    [
      [-1, 0, 5],
      [1, 0, 0],
    ],
  ] as [Vec3, Vec3][]) {
    const [one, other] = [drawnPrism, prism].map((shape) => crossShape(shape, from, direction));
    expect(one === null).toBe(other === null);
    if (!one || !other) continue;
    expect(one.distance).toBeCloseTo(other.distance);
    one.normal.forEach((n, i) => expect(n).toBeCloseTo(other.normal[i]!));
  }
});
