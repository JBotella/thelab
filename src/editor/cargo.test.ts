import { expect, it } from 'vitest';
import { boundsOf } from '@/core/geometry';
import { compose, IDENTITY, inverse, quatFromEuler, rotate, type Vec3 } from '@/core/math';
import { createEntity, getEntityShapes, getPart } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { aimAtSpindle, movePiece, placePart, placesAlong } from './mounting';
import { placeFragment } from './placeFragment';
import type { SurfaceHit } from './placement';

const car = createEntity('vehicle.kart', { transform: { position: [0, 0.451, 0] } });
const options = { yaw: 0, grid: 0.05, scale: 1, magnet: true };

it.each(['motor.combustion', 'motor.traction', 'electric.pack', 'primitive.box'])(
  '%s, al ponerlo en un coche desde la biblioteca, queda sujeto a él',
  (type) => {
    const hit = { target: car, point: [0, 0.253, 0.74], normal: [0, 1, 0] } as const;
    const piece = createEntity(type);
    const { fragment } = placeFragment(
      { entities: [piece], connections: [], controls: {}, programs: {} },
      hit,
      options,
      [car],
    );
    expect(fragment.connections).toMatchObject([{ kind: 'weld', a: piece.id, b: car.id }]);
  },
);

const place = (type: string, hit: SurfaceHit, others: EntityRecord[], yaw = 0) => {
  const piece = createEntity(type);
  const aimed = aimAtSpindle(piece, hit, { origin: [0, 3, 3], direction: [0, -1, 0] }, others);
  return { aimed, ...placePart(piece, aimed, { yaw, grid: 0.05 }, others) };
};
const offDeck = (piece: EntityRecord, on = car) => {
  const { at, width, depth } = getPart(on.type).vehicle!(on.params).deck;
  const { min, max } = boundsOf(
    getEntityShapes(piece),
    compose(inverse(on.transform), piece.transform),
  );
  return {
    base: min[1] - at[1],
    sides: Math.max(at[0] - width / 2 - min[0], max[0] - at[0] - width / 2),
    ends: Math.max(at[2] - depth / 2 - min[2], max[2] - at[2] - depth / 2),
  };
};
const expectOnDeck = (piece: EntityRecord, on = car) => {
  const { base, sides, ends } = offDeck(piece, on);
  expect(base).toBeCloseTo(0, 4);
  expect(sides).toBeLessThan(1e-4);
  // De lado, el de gasolina es más largo que la plataforma: queda centrado.
  expect(ends).toBeLessThan(0.031);
};

// Asiento, respaldo inclinado, una rueda por fuera, el morro y la propia plataforma.
const POINTED: [Vec3, Vec3][] = [
  [
    [0, 0.26, 0.1],
    [0, 1, 0],
  ],
  [
    [0.1, 0.5, 0.33],
    [0, 0.15, -0.99],
  ],
  [
    [0.65, 0.2, 0.7],
    [1, 0, 0],
  ],
  [
    [0, 0.32, -0.8],
    [0, 0.94, -0.34],
  ],
  [
    [0.35, 0.253, 0.9],
    [0, 1, 0],
  ],
];
const TURNED = createEntity('vehicle.kart', {
  transform: { position: [3, 0.451, -2], rotation: quatFromEuler(0.1, 2, 0) },
});

it.each(['motor.combustion', 'motor.traction', 'motor.electric', 'electric.pack'])(
  '%s va a la plataforma del coche, de pie y entero, se señale la parte que se señale',
  (type) => {
    for (const on of [car, TURNED]) {
      for (const [point, normal] of POINTED) {
        const local = compose(inverse(car.transform), { position: point, rotation: IDENTITY });
        const hit = {
          target: on,
          point: compose(on.transform, local).position,
          normal: rotate(on.transform.rotation, normal),
        };
        for (const yaw of [0, Math.PI / 2]) {
          const { entity, connection } = place(type, hit, [on], yaw);
          expectOnDeck(entity, on);
          expect(connection).toMatchObject({ kind: 'weld', b: on.id });
        }
      }
    }
  },
);

it('caben un motor eléctrico en el centro y su batería al lado, aunque se señale el motor', () => {
  const deck: SurfaceHit = { target: car, point: [0, 0.253, 0.74], normal: [0, 1, 0] };
  const { entity: motor } = place('motor.traction', deck, [car]);
  const onMotor: SurfaceHit = { target: motor, point: [0.02, 0.53, 0.74], normal: [0, 1, 0] };
  const { aimed } = place('electric.pack', onMotor, [car, motor]);
  expect(aimed.target).toBe(car);
  const pack = createEntity('electric.pack');
  const gap = (other: EntityRecord) => {
    const [a, b] = [motor, other].map((e) => boundsOf(getEntityShapes(e), e.transform));
    return Math.max(a!.min[0] - b!.max[0], b!.min[0] - a!.max[0]);
  };
  const free = [...placesAlong(pack, aimed, [car, motor])]
    .map((hit) => placePart(pack, hit, { yaw: 0, grid: 0.05 }, [car, motor]).entity)
    .find((piece) => gap(piece) > -0.003);
  expect(free).toBeDefined();
  expectOnDeck(free!);
});

it('con las flechas, un motor se monta al acercarlo a la plataforma y se suelta al sacarlo', () => {
  const motor = createEntity('motor.traction', {
    anchored: true,
    transform: { position: [2, 0.14, 0.74] },
  });
  const start: WorldDocument = {
    schemaVersion: 8,
    id: 'prueba',
    name: 'Prueba',
    simulation: { gravity: [0, -9.81, 0] },
    running: [],
    controls: {},
    programs: {},
    entities: { [car.id]: car, [motor.id]: motor },
    connections: {},
  };
  const to = (world: WorldDocument, position: Vec3) => {
    const piece = world.entities[motor.id]!;
    return movePiece(world, { ...piece, transform: { ...piece.transform, position } }, 0.05);
  };
  const on = to(start, [0.1, 0.45, 0.7]);
  expect(Object.values(on.connections)).toMatchObject([{ kind: 'weld', a: motor.id, b: car.id }]);
  expect(on.entities[motor.id]!.anchored).toBe(false);
  expectOnDeck(on.entities[motor.id]!);
  expect(Object.values(to(on, [2, 0.45, 0.7]).connections)).toEqual([]);
});
