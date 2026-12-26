import { afterEach, describe, expect, it } from 'vitest';
import { IDENTITY_TRANSFORM, type Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { getEntityMass } from '@/entities/mass';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import type { MaterialId } from '@/materials/catalog';
import { thermalOf } from '@/materials/thermal';
import { exchanged } from './Heat';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(entities: EntityRecord[], links: ConnectionRecord[] = []) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: entities.map(({ id }) => id),
    controls: {},
    programs: {},
  };
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, STILL);
  };
  return { game, world, run };
}
const put = (type: string, position: Vec3, params: PartParams = {}, anchored = true) =>
  createEntity(type, { params, anchored, transform: { position } });
const cube = (position: Vec3, side: number, materialId: MaterialId, anchored = false) =>
  createEntity('primitive.box', {
    params: { width: side, height: side, depth: side },
    materialId,
    anchored,
    transform: { position },
  });
const kitchen = (power: number) => {
  const outlet = put('electric.outlet', [3, 1, 2]);
  const heater = put('chemistry.heater', [0, 0.05, 0], { power });
  const cord = createConnection('cord', outlet.id, heater.id, { terminals: ['+', '+'] });
  return { outlet, heater, cord };
};
const HAND = { ...IDENTITY_TRANSFORM, position: [0, 1.3, 1] as Vec3 };

describe('reparto de calor', () => {
  it('no pierde energía ni se pasa del equilibrio, por largo que sea el paso', () => {
    const [a, b] = [
      { celsius: 200, capacity: 100, inner: 0 },
      { celsius: 20, capacity: 300, inner: 0 },
    ];
    const joules = exchanged(a, b, 0.01, 2000, 1e6);
    expect(200 - joules / 100).toBeCloseTo(65, 6);
    expect(20 + joules / 300).toBeCloseTo(65, 6);
  });
});

describe('calorimetría', () => {
  it('un metal caliente en agua acaba a la temperatura que da el balance de calor', async () => {
    const { outlet, heater, cord } = kitchen(3000);
    const metal = cube([0, 0.127, 0], 0.05, 'copper');
    const beaker = put('chemistry.beaker', [1, 0.2, 0], { fill: 40 });
    const { game, run } = await play([outlet, heater, metal, beaker], [cord]);
    run(60);
    const hot = game.glowOf(metal.id);
    const water = game.mixtureOf(beaker)!;
    const [cold, litres] = [water.temperature, water.volume];
    expect(hot).toBeGreaterThan(100);
    expect(cold).toBeCloseTo(20, 0);
    expect(game.carry(metal.id, HAND)).toBe(true);
    expect(game.release([1, 0.4, 0], beaker)).toBe(true);
    run(1);
    // Al entrar, el agua que lo toca hierve.
    expect(game.sizzleOf(beaker.id)).toBeGreaterThan(0);
    run(80);
    const own = getEntityMass(metal) * thermalOf('copper').heat;
    const bath = litres * 4180;
    const balance = (own * hot + bath * cold) / (own + bath);
    expect(balance).toBeGreaterThan(cold + 1);
    const reached = game.mixtureOf(beaker)!.temperature;
    expect(Math.abs(reached - balance)).toBeLessThan((balance - cold) * 0.15);
    expect(Math.abs(game.glowOf(metal.id) - reached)).toBeLessThan(2);
  });

  it('de dos cubos iguales y apoyados, el calor pasa del caliente al frío', async () => {
    const { outlet, heater, cord } = kitchen(3000);
    const [low, high] = [
      cube([0, 0.126, 0], 0.05, 'aluminium'),
      cube([0, 0.177, 0], 0.05, 'aluminium'),
    ];
    const apart = cube([1.5, 0.025, 0], 0.05, 'aluminium');
    const { game, run } = await play([outlet, heater, low, high, apart], [cord]);
    run(40);
    expect(game.glowOf(high.id)).toBeGreaterThan(25);
    expect(game.glowOf(low.id)).toBeGreaterThan(game.glowOf(high.id));
    expect(game.glowOf(apart.id)).toBeLessThan(20.5);
  });
});

describe('pinzas', () => {
  it('solo cogen lo pequeño y suelto', async () => {
    const [small, big, fixed] = [
      cube([0, 0.05, 0], 0.1, 'steel'),
      cube([2, 0.4, 0], 0.8, 'steel'),
      cube([-2, 0.05, 0], 0.1, 'steel', true),
    ];
    const { game } = await play([small, big, fixed]);
    expect([small, big, fixed].map((entity) => game.canCarry(entity))).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('lo que no cabe por la boca se queda en las pinzas, y suelto cae al suelo', async () => {
    const metal = cube([0, 0.05, 0], 0.3, 'steel');
    const beaker = put('chemistry.beaker', [1.5, 0.2, 0], { fill: 40 });
    const { game, run } = await play([metal, beaker]);
    expect(game.carry(metal.id, HAND)).toBe(true);
    expect(game.poseOf(metal.id)!.position).toEqual(HAND.position);
    expect(game.release([1.5, 0.4, 0], beaker)).toBe(false);
    expect(game.carrying?.id).toBe(metal.id);
    expect(game.release(null)).toBe(true);
    run(2);
    expect(game.poseOf(metal.id)!.position[1]).toBeCloseTo(0.15, 1);
    expect(game.carrying).toBeNull();
  });
});
