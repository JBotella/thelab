import { describe, expect, it } from 'vitest';
import { boundsOf } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity, getEntityShapes } from '@/entities/registry';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';
import { gearsMesh, offsetBetween } from '@/systems/mechanics/transmission';
import { fitGear, gearContacts, keepMeshed } from './gearing';
import { withConnections, withEntities } from './history';
import { linkPoints } from './linking';
import { dropPieces, movePiece, placePart } from './mounting';
import type { SurfaceHit } from './placement';
import { resizeEntity } from './transform';

const GRID = { yaw: 0, grid: 0.05 };
const empty: WorldDocument = {
  schemaVersion: 5,
  id: 'test',
  name: 'test',
  simulation: { gravity: [0, -9.81, 0] },
  entities: {},
  connections: {},
  running: [],
  controls: {},
  programs: {},
};

/** Monta piezas una tras otra, como el jugador. */
function bench() {
  let world = empty;
  const put = (type: string, hit: SurfaceHit, params: PartParams = {}) => {
    const part = createEntity(type, { params });
    const placed = placePart(part, hit, GRID, Object.values(world.entities));
    if (!placed.full) {
      const links: ConnectionRecord[] = placed.connection ? [placed.connection] : [];
      world = withConnections(withEntities(world, [placed.entity]), links);
    }
    return placed;
  };
  const floor = (x: number, z = 0): SurfaceHit => ({
    target: null,
    point: [x, 0, z],
    normal: [0, 1, 0],
  });
  const side = (axle: EntityRecord, y: number): SurfaceHit => {
    const [x, , z] = axle.transform.position;
    return { target: axle, point: [x + 0.05, y, z], normal: [1, 0, 0] };
  };
  const top = (piece: EntityRecord): SurfaceHit => {
    const { max } = boundsOf(getEntityShapes(piece), piece.transform);
    const [x, , z] = piece.transform.position;
    return { target: piece, point: [x + 0.1, max[1], z], normal: [0, 1, 0] };
  };
  return { world: () => world, put, floor, side, top };
}
const spanOf = (piece: EntityRecord) => {
  const { min, max } = boundsOf(getEntityShapes(piece), piece.transform);
  return [min[1], max[1]] as const;
};

describe('varias piezas en un eje', () => {
  it('se colocan una junto a otra, unidas al eje y sin salirse', () => {
    const { put, floor, top, side } = bench();
    const axle = put('mechanics.axle', floor(0)).entity;
    const placed = [put('mechanics.gear', side(axle, 0.2))];
    // Señalando siempre la cara de arriba de la última, como al apilarlas.
    for (;;) {
      const next = put('mechanics.gear', top(placed.at(-1)!.entity));
      if (next.full) break;
      placed.push(next);
    }
    expect(placed).toHaveLength(8);
    const [low, high] = spanOf(axle);
    const spans = placed.map(({ entity }) => spanOf(entity)).sort((a, b) => a[0] - b[0]);
    expect(spans[0]![0]).toBeGreaterThanOrEqual(low - 1e-6);
    expect(spans.at(-1)![1]).toBeLessThanOrEqual(high + 1e-6);
    spans
      .slice(1)
      .forEach(([start], i) => expect(start).toBeGreaterThanOrEqual(spans[i]![1] - 1e-6));
    for (const { connection } of placed) expect(connection).toMatchObject({ b: axle.id });
  });

  it('con el eje lleno, la pieza que se arrastra se queda donde estaba', () => {
    const { put, floor, side, world } = bench();
    const axle = put('mechanics.axle', floor(0), { height: 0.2 }).entity;
    put('mechanics.gear', side(axle, 0.1));
    const loose = put('mechanics.gear', floor(3)).entity;
    expect(dropPieces(world(), loose.id, [loose.id], side(axle, 0.1), GRID)).toBe(world());
  });
});

describe('engranajes', () => {
  const gearAt = (position: Vec3, params: PartParams = {}) =>
    createEntity('mechanics.gear', { params, transform: { position } });

  it('se mueven si sus dientes se tocan, aunque no coincidan en altura ni en tamaño', () => {
    const big = gearAt([0, 0, 0]);
    expect(gearsMesh(big, gearAt([0.64, 0.09, 0]))).toBe(true);
    expect(gearsMesh(big, gearAt([0.64, 0.11, 0]))).toBe(false);
    expect(gearsMesh(big, gearAt([0.7, 0, 0]))).toBe(true);
    expect(gearsMesh(big, gearAt([0.73, 0, 0]))).toBe(false);
    const fine = { module: 0.03 };
    expect(gearsMesh(big, gearAt([0.58, 0.02, 0], fine))).toBe(true);
    expect(gearContacts(big, [gearAt([0.58, 0.02, 0], fine)])[0]).toMatchObject({
      turns: true,
      flaw: 'teeth',
    });
  });

  it('en un eje cercano, el nuevo toma los dientes que llenan la distancia', () => {
    const { put, floor, side } = bench();
    const [a, b] = [0, 0.6].map((x) => put('mechanics.axle', floor(x)).entity);
    const first = put('mechanics.gear', side(a!, 0.3)).entity;
    const second = put('mechanics.gear', side(b!, 0.3), { module: 0.03 }).entity;
    expect(second.params).toMatchObject({ teeth: 14, module: 0.04 });
    expect(gearContacts(first, [second])[0]).toMatchObject({ turns: true, flaw: null });
  });

  it('al cambiar los dientes de uno, los demás lo siguen con sus ejes y el motor no se mueve', () => {
    const { put, floor, side, top, world } = bench();
    const motor = put('motor.electric', floor(0)).entity;
    const first = put('mechanics.gear', {
      target: motor,
      point: [0, 0.4, 0],
      normal: [0, 1, 0],
    }).entity;
    const axles = [0.65, 1.3].map((x) => put('mechanics.axle', floor(x)).entity);
    const [second, third] = axles.map((axle) => put('mechanics.gear', side(axle, 0.45)).entity);
    const pulley = put('mechanics.pulley', top(third!)).entity;
    const before = world();
    for (const teeth of [8, 30]) {
      const resized = resizeEntity(before.entities[second!.id]!, { teeth });
      const after = keepMeshed(before, withEntities(before, [resized]));
      const now = ({ id }: EntityRecord) => after.entities[id]!;
      expect(now(motor)).toBe(motor);
      expect(now(first)).toBe(before.entities[first.id]);
      for (const [a, b] of [
        [first, second!],
        [second!, third!],
      ] as const) {
        const [contact] = gearContacts(now(a), [now(b)]);
        expect(contact).toMatchObject({ turns: true, flaw: null });
      }
      for (const piece of [third!, pulley]) {
        expect(Math.hypot(...offsetBetween(now(axles[1]!), now(piece)).radial)).toBeCloseTo(0);
      }
    }
  });

  it('sin imán se queda donde se deja: solo gira, y solo si ya se tocan', () => {
    const { put, floor, world } = bench();
    const still = put('mechanics.gear', floor(0)).entity;
    const other = put('mechanics.gear', floor(3), { module: 0.03 }).entity;
    for (const [x, touches] of [
      [0.8, false],
      [0.6, true],
    ] as const) {
      const options = { ...GRID, magnet: false };
      const dropped = dropPieces(world(), other.id, [other.id], floor(x), options);
      const wanted = {
        ...other,
        transform: { ...other.transform, position: [x, other.transform.position[1], 0] as Vec3 },
      };
      const pushed = movePiece(world(), wanted, 0.05, false);
      const fresh = placePart(
        createEntity('mechanics.gear', { params: { module: 0.03 } }),
        floor(x),
        options,
        [still],
      );
      for (const gear of [dropped.entities[other.id]!, pushed.entities[other.id]!, fresh.entity]) {
        expect(gear.transform.position[0]).toBeCloseTo(x, 1);
        expect(Math.abs(gear.transform.position[0] - x)).toBeLessThan(0.03);
        expect(gear.params).toMatchObject({ teeth: 16, module: 0.03 });
        expect(gearsMesh(still, gear)).toBe(touches);
      }
    }
  });

  it('«Encajar» iguala los dientes, conserva el tamaño y acerca su eje', () => {
    const { put, floor, side, world } = bench();
    const [a, b] = [0, 2].map((x) => put('mechanics.axle', floor(x)).entity);
    const big = put('mechanics.gear', side(a!, 0.3)).entity;
    const small = put('mechanics.gear', side(b!, 0.3), { module: 0.03 }).entity;
    const moved = movePiece(
      world(),
      { ...b!, transform: { ...b!.transform, position: [0.61, b!.transform.position[1], 0] } },
      null,
    );
    const fitted = fitGear(moved, small.id, big.id)!;
    expect(fitted.entities[small.id]!.params).toMatchObject({ teeth: 12, module: 0.04 });
    expect(
      gearContacts(fitted.entities[big.id]!, [fitted.entities[small.id]!])[0]!.flaw,
    ).toBeNull();
    const { radial } = offsetBetween(fitted.entities[b!.id]!, fitted.entities[small.id]!);
    expect(Math.hypot(...radial)).toBeCloseTo(0);
  });

  it('un eje que se acerca con su engranaje puesto lo encaja con el vecino', () => {
    const { put, floor, side, world } = bench();
    const [a, b] = [0, 2].map((x) => put('mechanics.axle', floor(x)).entity);
    const [still, carried] = [a!, b!].map((axle) => put('mechanics.gear', side(axle, 0.3)).entity);
    const next = dropPieces(world(), b!.id, [b!.id], floor(0.7), GRID);
    const [gear, axle] = [next.entities[carried!.id]!, next.entities[b!.id]!];
    expect(gear.transform.position[0]).toBeCloseTo(0.64);
    expect(axle.transform.position[0]).toBeCloseTo(0.64);
    expect(gearContacts(still!, [gear])[0]!.flaw).toBeNull();
  });
});

describe('correas', () => {
  const at = ({ id }: EntityRecord) => ({
    entity: id,
    point: [0, 0, 0] as Vec3,
    normal: [0, 1, 0] as Vec3,
  });

  it('la segunda polea se desliza por su eje hasta quedar a nivel', () => {
    const { put, floor, side, world } = bench();
    const [a, b] = [0, 1.2].map((x) => put('mechanics.axle', floor(x)).entity);
    const low = put('mechanics.pulley', side(a!, 0.3)).entity;
    const high = put('mechanics.pulley', side(b!, 0.8)).entity;
    const result = linkPoints('belt', at(low), at(high), world());
    if (!('moved' in result) || !result.moved) throw new Error('No se ha nivelado');
    expect(result.moved.id).toBe(high.id);
    expect(result.moved.transform.position[1]).toBeCloseTo(low.transform.position[1]);
  });

  it('si ninguna puede moverse, lo explica; y no se repite', () => {
    const { put, floor, world } = bench();
    const low = put('mechanics.pulley', floor(0)).entity;
    const box = put('primitive.box', floor(2)).entity;
    const high = put('mechanics.pulley', {
      target: box,
      point: [2, 1, 0],
      normal: [0, 1, 0],
    }).entity;
    expect(linkPoints('belt', at(low), at(high), world())).toHaveProperty('error');
    const level = put('mechanics.pulley', floor(1)).entity;
    const belted = withConnections(world(), [createConnection('belt', low.id, level.id)]);
    expect(linkPoints('belt', at(low), at(level), world())).toHaveProperty('connection');
    expect(linkPoints('belt', at(level), at(low), belted)).toHaveProperty('error');
  });
});
