import { afterEach, describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { getEntityMass } from '@/entities/mass';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { initialLiquidMass } from '@/systems/mechanics/liquid';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const G = 9.81;
const part = (type: string, position: Vec3, options: EntityOptions = {}) =>
  createEntity(type, { ...options, transform: { position } });

let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(entities: EntityRecord[], links: ConnectionRecord[]) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: [],
    controls: {},
    programs: {},
  };
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  game.setPhase('running');
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, STILL);
  };
  return { game, run };
}

/** Un depósito colgado de una cuerda, que mide lo que pesa. */
const hung = (fill: number) => {
  const tank = part('fluid.tank', [0, 1.5, 0], { params: { fill } });
  const top = part('primitive.box', [0, 3.5, 0], { anchored: true, params: { height: 0.1 } });
  const rope = createConnection('rope', tank.id, top.id, {
    anchorA: [0, 0.45, 0],
    anchorB: [0, -0.05, 0],
  });
  return { tank, top, rope };
};

describe('peso del líquido', () => {
  it('un depósito lleno tira de la cuerda con su peso y el del agua', async () => {
    const { tank, top, rope } = hung(50);
    const { game, run } = await play([tank, top], [rope]);
    run(3);
    const water = initialLiquidMass(tank);
    expect(water).toBeCloseTo(Math.PI * 0.282 ** 2 * 0.882 * 500, 0);
    const weight = (getEntityMass(tank) + water) * G;
    expect(game.ropeReading(rope)!.tension / weight).toBeCloseTo(1, 1);
  });

  it('al llenarse, pesa cada vez más: un kilo por litro', async () => {
    const { tank, top, rope } = hung(0);
    const main = part('fluid.main', [2, 0.06, 0], { anchored: true });
    const spout = part('fluid.spout', [0.6, 1.9, 0], { anchored: true });
    // El caño mira hacia +X: se gira para que caiga dentro.
    const turned = {
      ...spout,
      transform: {
        ...spout.transform,
        rotation: [0, 1, 0, 0] as const,
        position: [0.4, 2, 0] as Vec3,
      },
    };
    const pipe = createConnection('pipe', main.id, turned.id, { terminals: ['a', 'a'] });
    const { game, run } = await play([tank, top, main, turned], [rope, pipe]);
    run(1);
    const before = game.ropeReading(rope)!.tension;
    const litres = game.fluidOf(tank.id)!.volume! * 1000;
    run(5);
    const more = game.fluidOf(tank.id)!.volume! * 1000 - litres;
    expect(more).toBeGreaterThan(5);
    expect((game.ropeReading(rope)!.tension - before) / (more * G)).toBeCloseTo(1, 0);
  });

  it('en una balanza, baja el lado que tiene más agua', async () => {
    const stand = part('primitive.box', [0, 0.5, 0], {
      anchored: true,
      params: { width: 0.1, height: 1, depth: 0.4 },
    });
    const beam = part('primitive.box', [0, 1.04, 0], {
      materialId: 'wood',
      params: { width: 2, height: 0.06, depth: 0.4 },
    });
    const vessel = (x: number, fill: number) =>
      part('fluid.tank', [x, 1.22, 0], { params: { radius: 0.15, height: 0.3, fill } });
    const [light, heavy] = [vessel(-0.8, 20), vessel(0.8, 40)];
    const { game, run } = await play(
      [stand, beam, light, heavy],
      [
        createConnection('hinge', beam.id, stand.id, { anchorA: [0, -0.03, 0], axis: [0, 0, 1] }),
        createConnection('weld', light.id, beam.id),
        createConnection('weld', heavy.id, beam.id),
      ],
    );
    run(2);
    expect(game.poseOf(heavy.id)!.position[1]).toBeLessThan(1.1);
    expect(game.poseOf(light.id)!.position[1]).toBeGreaterThan(1.3);
  });
});
