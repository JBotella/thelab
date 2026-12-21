import { describe, expect, it } from 'vitest';
import { gearOutline, pitchRadius } from '@/core/gear';
import { boundsOf } from '@/core/geometry';
import { compose, IDENTITY, quatFromEuler, rotate, toLocal, type Vec3 } from '@/core/math';
import { createEntity, getEntityShapes, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { gearsMesh } from '@/systems/mechanics/transmission';
import { linkPoints, toLinkPoint } from './linking';
import { aimAtSpindle, movePiece, placePart, snapToFace } from './mounting';
import type { SurfaceHit } from './placement';

const GRID = { yaw: 0, grid: 0.25 };
const FREE = { yaw: 0, grid: null };
const make = (type: string, position: Vec3 = [0, 0, 0], options: EntityOptions = {}) =>
  createEntity(type, { ...options, transform: { position, ...options.transform } });
const on = (target: EntityRecord | null, point: Vec3, normal: Vec3 = [0, 1, 0]): SurfaceHit => ({
  target,
  point,
  normal,
});
const expectVec = (actual: Vec3, expected: Vec3) =>
  actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!, 5));

describe('montaje automático', () => {
  it('una pieza normal solo se apoya', () => {
    const { connection, entity } = placePart(make('primitive.box'), on(null, [1, 0, 1]), GRID, []);
    expect(connection).toBeNull();
    expect(entity.transform.position[1]).toBeCloseTo(0.5);
  });

  it('un motor queda fijo en el suelo y soldado a una pieza', () => {
    const floor = placePart(make('motor.electric'), on(null, [1, 0, 1]), GRID, []);
    expect(floor.entity.anchored).toBe(true);
    expect(floor.connection).toBeNull();
    const plate = make('primitive.plate');
    const { connection } = placePart(make('motor.electric'), on(plate, [0, 0.025, 0]), GRID, []);
    expect(connection).toMatchObject({ kind: 'weld', b: plate.id });
  });

  it('un engranaje en una pared gira con el eje perpendicular a ella', () => {
    const hit = on(null, [1.02, 2.01, -8], [0, 0, 1]);
    const { entity, connection } = placePart(make('mechanics.gear'), hit, GRID, []);
    expectVec(rotate(entity.transform.rotation, [0, 1, 0]), [0, 0, 1]);
    expect(entity.transform.position[0]).toBeCloseTo(1);
    expect(entity.transform.position[1]).toBeCloseTo(2);
    expect(entity.transform.position[2]).toBeGreaterThan(-8);
    expect(connection).toMatchObject({ kind: 'hinge', b: null, axis: [0, 1, 0] });
  });

  it('en un motor se centra en su eje, esté como esté, y queda accionado', () => {
    const motor = make('motor.electric', [1, 2, 3], {
      transform: { rotation: quatFromEuler(0.4, 1, 0.7) },
    });
    for (const type of ['mechanics.gear', 'primitive.plate', 'mechanics.axle']) {
      const { entity, connection } = placePart(make(type), on(motor, [1.1, 2.1, 3]), FREE, []);
      const [x, y, z] = toLocal(motor.transform, entity.transform.position);
      expect([x, z].every((v) => Math.abs(v) < 1e-9)).toBe(true);
      expect(y).toBeGreaterThan(0.2);
      expect(connection).toMatchObject({ kind: 'hinge', a: entity.id, b: motor.id });
    }
  });

  it('en un eje se ensarta donde se señala, sin salirse por los extremos', () => {
    const axle = make('mechanics.axle', [0, 1, 0]);
    const place = (y: number) =>
      placePart(make('mechanics.wheel'), on(axle, [0.05, y, 0], [1, 0, 0]), FREE, []);
    expect(place(1.2).entity.transform.position[1]).toBeCloseTo(1.2);
    const { entity, connection } = place(1.5);
    expect(boundsOf(getEntityShapes(entity), entity.transform).max[1]).toBeCloseTo(1.5);
    expect(connection).toMatchObject({ kind: 'weld', b: axle.id });
  });

  it('encaja con el engranaje vecino: distancia exacta y sin que los dientes se pisen', () => {
    for (const [teeth, angle, spin] of [
      [16, 0.3, 0],
      [9, 2.1, 0.5],
      [40, -1.2, 1.234],
    ] as const) {
      const size = (n: number) => ({ teeth: n, module: 0.04 });
      const neighbour = make('mechanics.gear', [0, 1, 0], {
        params: size(23),
        transform: { rotation: quatFromEuler(0, spin, 0) },
      });
      const distance = pitchRadius(size(23)) + pitchRadius(size(teeth));
      const pointed = distance + 0.05;
      const point: Vec3 = [Math.cos(angle) * pointed, 0.95, Math.sin(angle) * pointed];
      const template = make('mechanics.gear', [0, 0, 0], { params: size(teeth) });
      const { entity } = placePart(template, on(null, point), FREE, [neighbour]);
      expect(gearsMesh(entity, neighbour)).toBe(true);
      const [x, , z] = entity.transform.position;
      expect(Math.hypot(x, z)).toBeCloseTo(distance, 6);
      expect(penetration(entity, neighbour)).toBeLessThan(0.002);
      expect(penetration(neighbour, entity)).toBeLessThan(0.002);
    }
  });
});

describe('ejes fáciles de acertar', () => {
  const axle = make('mechanics.axle', [0, 0.5, 0]);
  const eye: Vec3 = [0, 1.6, 4];
  /** Mirando desde `eye` hacia un punto, con el suelo detrás. */
  const aim = (type: string, x: number, y: number, floorZ = -2) => {
    const length = Math.hypot(x, y - eye[1], eye[2]);
    const sight = {
      origin: eye,
      direction: [x / length, (y - eye[1]) / length, -eye[2] / length] as Vec3,
    };
    return aimAtSpindle(make(type), on(null, [0, 0, floorZ]), sight, [axle]);
  };

  it('señalar cerca del eje es señalar el eje, a esa altura', () => {
    const hit = aim('mechanics.gear', 0.15, 0.7);
    expect(hit.target).toBe(axle);
    expect(hit.point[1]).toBeCloseTo(0.7, 1);
  });

  it('no atrae desde lejos, ni a través de otra cosa, ni a lo que no se ensarta', () => {
    expect(aim('mechanics.gear', 0.6, 0.7).target).toBeNull();
    expect(aim('mechanics.gear', 0.15, 0.7, 2).target).toBeNull();
    expect(aim('primitive.box', 0.15, 0.7).target).toBeNull();
  });

  it('también atraen los motores, pero solo si se ven pequeños', () => {
    const down: Vec3 = [0, -1, 0];
    const near = (motor: EntityRecord, away: number) => {
      const hit = on(null, [away, 0, 0]);
      const sight = { origin: [away, 3, 0] as Vec3, direction: down };
      return aimAtSpindle(make('mechanics.gear'), hit, sight, [motor]).target;
    };
    const small = make('motor.electric', [0, 0.04, 0], { params: { radius: 0.04, height: 0.08 } });
    expect(near(small, 0.1)).toBe(small);
    expect(near(small, 0.4)).toBeNull();
    expect(near(make('motor.electric', [0, 0.2, 0]), 0.25)).toBeNull();
  });
});

describe('mover piezas mecánicas', () => {
  const axle = make('mechanics.axle', [2, 0.5, 0]);
  const floor = placePart(make('mechanics.gear'), on(null, [0, 0, 0]), GRID, []);
  const world: WorldDocument = {
    schemaVersion: 5,
    id: 'test',
    name: 'Prueba',
    simulation: { gravity: [0, -9.81, 0] },
    running: [],
    controls: {},
    programs: {},
    entities: { [axle.id]: axle, [floor.entity.id]: floor.entity },
    connections: { [floor.connection!.id]: floor.connection! },
  };
  const to = (from: WorldDocument, position: Vec3) => {
    const gear = from.entities[floor.entity.id]!;
    return movePiece(from, { ...gear, transform: { ...gear.transform, position } }, 0.25);
  };
  const links = (w: WorldDocument) => Object.values(w.connections);

  it('al llegar a un eje se ensarta y deja de girar sobre el suelo', () => {
    const mounted = to(world, [1.9, 0.5, 0.1]);
    expect(links(mounted)).toHaveLength(1);
    expect(links(mounted)[0]).toMatchObject({ kind: 'weld', b: axle.id });
    const [x, , z] = mounted.entities[floor.entity.id]!.transform.position;
    expect([x, z]).toEqual([2, 0]);
  });

  it('sigue montado al deslizarlo por el eje y se suelta al alejarlo', () => {
    const mounted = to(world, [1.9, 0.5, 0.1]);
    const slid = to(mounted, [2, 0.8, 0]);
    expect(links(slid)).toEqual(links(mounted));
    expect(slid.entities[floor.entity.id]!.transform.position[1]).toBeGreaterThan(0.6);
    expect(links(to(slid, [3, 0.8, 0]))).toHaveLength(0);
  });

  it('al girarla o subirla se suelta del suelo', () => {
    const gear = world.entities[floor.entity.id]!;
    const turned = { ...gear.transform, rotation: quatFromEuler(Math.PI / 2, 0, 0) };
    expect(links(movePiece(world, { ...gear, transform: turned }, 0.25))).toHaveLength(0);
    expect(links(to(world, [1, 0.6, 0]))).toHaveLength(0);
  });

  it('lejos de un eje conserva su unión', () => {
    const y = floor.entity.transform.position[1];
    expect(links(to(world, [1, y, 0]))).toEqual([floor.connection]);
  });

  it('también se monta en un motor', () => {
    const motor = make('motor.electric', [4, 0.2, 0]);
    const withMotor = { ...world, entities: { ...world.entities, [motor.id]: motor } };
    expect(links(to(withMotor, [4.1, 0.05, 0]))[0]).toMatchObject({ kind: 'hinge', b: motor.id });
  });
});

/** Cuánto entran las puntas de los dientes de `a` en el material de `b`, en metros. */
function penetration(a: EntityRecord, b: EntityRecord): number {
  const gear = (e: EntityRecord) => ({ teeth: e.params.teeth!, module: e.params.module! });
  const tooth = gearOutline(gear(b)).slice(0, 5);
  const pitch = (2 * Math.PI) / gear(b).teeth;
  let deepest = 0;
  for (const { angle, radius } of gearOutline(gear(a))) {
    const position: Vec3 = [Math.cos(angle) * radius, 0, -Math.sin(angle) * radius];
    const world = compose(a.transform, { position, rotation: IDENTITY }).position;
    const [x, , z] = toLocal(b.transform, world);
    // Ángulo dentro de un diente, y radio del contorno ahí.
    const theta = Math.atan2(-z, x);
    let local = theta - Math.round(theta / pitch) * pitch;
    if (local < tooth[0]!.angle) local += pitch;
    const i = tooth.findIndex((p, k) => local >= p.angle && local <= (tooth[k + 1]?.angle ?? -9));
    const [p, q] = [tooth[i]!, tooth[i + 1]!];
    const edge = p.radius + ((q.radius - p.radius) * (local - p.angle)) / (q.angle - p.angle);
    deepest = Math.max(deepest, edge - Math.hypot(x, z));
  }
  return deepest;
}

describe('herramienta Unir', () => {
  const world = (...pieces: EntityRecord[]) => ({
    entities: Object.fromEntries(pieces.map((e) => [e.id, e])),
    connections: {},
  });

  it('ajusta el punto a la cuadrícula de la cara o a su centro', () => {
    const plate = make('primitive.box', [5, 0.5, 0], { params: { width: 1.1 } });
    expectVec(snapToFace(on(plate, [5.02, 1, 0.23]), 0.25), [5, 1, 0.25]);
    expectVec(snapToFace(on(plate, [5.02, 1, 0.23]), null), [5.02, 1, 0.23]);
  });

  it('la bisagra guarda punto y eje respecto a la pieza que se mueve', () => {
    const door = make('primitive.box', [1, 0.5, 0]);
    const post = make('primitive.box', [0, 0.5, 0]);
    const first = toLinkPoint(on(door, [0.5, 1, 0]), 0.25);
    const second = toLinkPoint(on(post, [0.5, 1, 0]), 0.25);
    expect(linkPoints('hinge', first, second, world(door, post))).toMatchObject({
      connection: {
        kind: 'hinge',
        a: door.id,
        b: post.id,
        anchorA: [-0.5, 0.5, 0],
        axis: [0, 1, 0],
      },
    });
  });

  it('soldar al suelo fija la pieza, en cualquier orden', () => {
    const cube = make('primitive.box');
    const piece = toLinkPoint(on(cube, [0, 0.5, 0]), null);
    const floor = toLinkPoint(on(null, [2, 0, 0]), null);
    const anchored = { anchor: { anchored: true } };
    expect(linkPoints('weld', piece, floor, world(cube))).toMatchObject(anchored);
    expect(linkPoints('weld', floor, piece, world(cube))).toMatchObject(anchored);
  });

  it('explica lo que no se puede unir', () => {
    const [cube, pulley] = [make('primitive.box'), make('mechanics.pulley')];
    const tilted = make('mechanics.pulley', [2, 0, 0], {
      transform: { rotation: quatFromEuler(1, 0, 0) },
    });
    const at = (e: EntityRecord | null) => toLinkPoint(on(e, [0, 0, 0]), null);
    const all = world(cube, pulley, tilted);
    expect(linkPoints('weld', at(cube), at(cube), all)).toHaveProperty('error');
    expect(linkPoints('ball', at(null), at(null), all)).toHaveProperty('error');
    expect(linkPoints('belt', at(cube), at(pulley), all)).toHaveProperty('error');
    expect(linkPoints('belt', at(pulley), at(tilted), all)).toHaveProperty('error');
  });
});
