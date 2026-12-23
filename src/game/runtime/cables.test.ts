import { afterEach, expect, it } from 'vitest';
import { add, dot, rotate, scale, subtract, type Transform, type Vec3 } from '@/core/math';
import { HangingCable, type CablePlug } from '@/engine/rendering/HangingCable';
import { createEntity, listParts } from '@/entities/registry';
import type { WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { cableEnd, isCable, terminalsOf, toWorld } from '@/systems/electricity/terminals';
import { createConnection } from '@/entities/connections';
import { GameRuntime } from './GameRuntime';

let runtime: GameRuntime;
afterEach(() => runtime.dispose());

async function start(world: WorldDocument) {
  // Sin dar ningún paso: al abrir el laboratorio, los cables ya encuentran las piezas.
  runtime = await GameRuntime.create(createWorkshop(), world);
  expect(runtime.stale).toBe(false);
}

/** m que se mete en lo sólido un cable de ese radio, como mucho. */
const depthAt = (point: Vec3, radius: number) =>
  Math.max(
    0,
    ...runtime
      .surfacesNear(point, radius)
      .map((surface) => radius - dot(subtract(point, surface.point), surface.normal)),
  );

it('cada borne saca su cable hacia fuera de la pieza', async () => {
  const pieces = listParts()
    .map(({ type }) => createEntity(type))
    .filter((piece) => terminalsOf(piece).length > 0)
    .map((piece, i) => ({
      ...piece,
      transform: { ...piece.transform, position: [-60 + i * 4, 30, 80] as Vec3 },
    }));
  await start({
    ...createStarterWorld(),
    entities: Object.fromEntries(pieces.map((piece) => [piece.id, piece])),
    connections: {},
  });
  const buried = pieces.flatMap((piece) =>
    terminalsOf(piece).flatMap(({ id }) =>
      (['wire', 'cord'] as const).flatMap((kind) => {
        const { point, size, direction } = cableEnd({ ...WIRE, kind }, piece, id)!;
        const at = (far: number) => toWorld(piece.transform, add(point, scale(direction, far)));
        // Lo que sale recto: 9 radios de un cable que ocupa 0,4 del borne.
        return [2, 2.8, 3.6].some((far) => depthAt(at(far * size), 0.4 * size) > 0.1 * size)
          ? [`${piece.type} ${id} ${kind}`]
          : [];
      }),
    ),
  );
  expect(buried).toEqual([]);
});

it('ningún cable del laboratorio nuevo se mete en una pieza', async () => {
  const world = createStarterWorld();
  await start(world);
  const plug = (
    transform: Transform,
    end: NonNullable<ReturnType<typeof cableEnd>>,
  ): CablePlug => ({
    point: toWorld(transform, end.point),
    direction: rotate(transform.rotation, end.direction),
  });
  const bad: string[] = [];
  const cables = Object.values(world.connections).filter(isCable);
  expect(cables.length).toBeGreaterThan(5);
  for (const link of cables) {
    const [from, to] = [world.entities[link.a]!, world.entities[link.b!]!];
    const [a, b] = [
      cableEnd(link, from, link.terminals![0])!,
      cableEnd(link, to, link.terminals![1])!,
    ];
    const radius = Math.min(a.size, b.size) * 0.4;
    const cable = new HangingCable(radius);
    const near = (point: Vec3, reach: number) => runtime.surfacesNear(point, reach);
    for (let i = 0; i < 120; i++) {
      cable.update(plug(from.transform, a), plug(to.transform, b), near);
    }
    const deepest = Math.max(...cable.points.slice(2, -2).map((p) => depthAt(p, radius)));
    if (deepest > radius * 0.7)
      bad.push(`${from.name} → ${to.name}: ${(deepest * 1000).toFixed(1)} mm`);
  }
  expect(bad).toEqual([]);
});

const WIRE = createConnection('wire', 'a', 'b', { terminals: ['a', 'b'] });
