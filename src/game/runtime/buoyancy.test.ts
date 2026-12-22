import { afterEach, describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { getEntityMass } from '@/entities/mass';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { getMaterial, type MaterialId } from '@/materials/catalog';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const G = 9.81;
const part = (type: string, position: Vec3, options: EntityOptions = {}) =>
  createEntity(type, { ...options, transform: { position, ...options.transform } });

let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(
  entities: EntityRecord[],
  links: ConnectionRecord[] = [],
  simulation = createStarterWorld().simulation,
) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    simulation,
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
  const heightOf = (entity: EntityRecord) => game.poseOf(entity.id)!.position[1];
  return { game, run, heightOf };
}

const pool = (options: EntityOptions['params'] = {}) =>
  part('fluid.pool', [0, 0.5, 0], { anchored: true, params: options });
/** Altura del agua, contando lo que la ha hecho subir. */
const surface = (game: GameRuntime, water: EntityRecord) => 0.03 + game.levelOf(water) * 0.97;
const cube = (materialId: MaterialId, side = 0.2, position: Vec3 = [0, 1.2, 0]) =>
  part('primitive.box', position, {
    materialId,
    params: { width: side, height: side, depth: side },
  });

describe('flotación', () => {
  it.each(['wood', 'foam'] as const)('%s flota, hundido según su densidad', async (material) => {
    const [water, box] = [pool(), cube(material)];
    const { game, run, heightOf } = await play([water, box]);
    run(15);
    const { density } = getMaterial(material).physical;
    const sunk = surface(game, water) - (heightOf(box) - 0.1);
    expect(sunk / 0.2).toBeCloseTo(density / 1000, 1);
    expect(game.liftOf(box.id)! / (getEntityMass(box) * G)).toBeCloseTo(1, 1);
    expect(game.motionOf(box.id).speed).toBeLessThan(0.03);
  });

  it('el acero se hunde y pesa menos dentro del agua', async () => {
    const water = pool();
    const box = cube('steel', 0.2, [0, 0.45, 0]);
    const beam = part('primitive.box', [0, 2.5, 0], { anchored: true, params: { height: 0.1 } });
    const rope = createConnection('rope', box.id, beam.id, {
      anchorA: [0, 0.1, 0],
      anchorB: [0, -0.05, 0],
    });
    const { game, run } = await play([water, box, beam], [rope]);
    run(4);
    // Arquímedes: pierde el peso del agua que aparta, 8 litros.
    const lost = getEntityMass(box) * G - game.ropeReading(rope)!.tension;
    expect(lost / (8 * G)).toBeCloseTo(1, 1);
    expect(game.levelOf(water)).toBeGreaterThan(0.8);
  });

  it('el agua sube lo que ocupa lo que se mete, y si no cabe se derrama', async () => {
    const water = pool({ fill: 99 });
    const box = cube('concrete', 0.4);
    const { game, run } = await play([water, box]);
    const before = game.levelOf(water);
    run(4);
    expect(before).toBeCloseTo(0.99, 5);
    expect(game.levelOf(water)).toBeCloseTo(1, 3);
    const area = 2.34 * 1.34;
    expect(game.fluidOf(water.id)!.volume).toBeCloseTo(area * 0.97 - 0.064, 2);
  });

  it('un casco de acero flota, aguanta carga y se hunde si pesa demasiado', async () => {
    const heights: number[] = [];
    for (const side of [0, 0.2, 0.33]) {
      const water = pool();
      const hull = part('fluid.hull', [0, 0.9, 0]);
      const load = side ? [cube('steel', side, [0, 0.735 + side / 2, 0])] : [];
      const { game, run, heightOf } = await play([water, hull, ...load]);
      run(12);
      heights.push(heightOf(hull));
      if (side === 0.2) expect(heightOf(load[0]!)).toBeCloseTo(heightOf(hull) - 0.07, 1);
      expect(game.levelOf(hull)).toBe(side === 0.33 ? 1 : 0);
      game.dispose();
    }
    runtime = null;
    const [empty, loaded, sunk] = heights;
    expect(empty!).toBeGreaterThan(0.8);
    expect(empty! - loaded!).toBeCloseTo(62.8 / 600, 1);
    expect(sunk!).toBeLessThan(0.3);
  });

  it('un tablón de canto se tumba', async () => {
    const water = pool();
    const plank = part('primitive.box', [0, 0.9, 0], {
      materialId: 'wood',
      params: { width: 0.4, height: 0.05, depth: 0.3 },
      transform: { rotation: [0, 0, Math.sin(0.7), Math.cos(0.7)] },
    });
    const { game, run } = await play([water, plank]);
    run(10);
    const [x, , z] = game.poseOf(plank.id)!.rotation;
    expect(Math.abs(1 - 2 * (x * x + z * z))).toBeGreaterThan(0.98);
  });

  it('se puede detener y volver a iniciar con algo en el agua', async () => {
    const [water, box] = [pool(), cube('wood')];
    const { game, run, heightOf } = await play([water, box]);
    run(2);
    game.setPhase('stopped');
    run(0.1);
    expect(game.liftOf(box.id)).toBeNull();
    game.setPhase('running');
    run(6);
    expect(heightOf(box)).toBeCloseTo(0.78, 1);
  });

  it('en ingravidez no hay empuje', async () => {
    const [water, box] = [pool(), cube('foam', 0.2, [0, 0.5, 0])];
    const { game, run, heightOf } = await play([water, box], [], { gravity: [0, 0, 0] });
    run(3);
    expect(heightOf(box)).toBeCloseTo(0.5, 2);
    expect(game.motionOf(box.id).speed).toBeLessThan(0.01);
  });
});
