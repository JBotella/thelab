import { afterEach, describe, expect, it } from 'vitest';
import { volumeOf } from '@/core/geometry';
import { IDENTITY_TRANSFORM, type Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { getEntityMass } from '@/entities/mass';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import type { MaterialId } from '@/materials/catalog';
import { GameRuntime } from './GameRuntime';
import { Heat } from './Heat';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(entities: EntityRecord[], links: ConnectionRecord[] = [], live = true) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: live ? entities.map(({ id }) => id) : [],
    controls: {},
    programs: {},
  };
  runtime?.dispose();
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  const run = (seconds: number, until = () => false) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      game.advance(1 / 60, STILL);
      if (until()) return i / 60;
    }
    return Infinity;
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
const HAND = { ...IDENTITY_TRANSFORM, position: [0, 1.3, 1] as Vec3 };

describe('calor latente', () => {
  it('no se pierde: al enfriarse devuelve lo que costó fundirlo', () => {
    const heat = new Heat();
    const metal = cube([0, 0, 0], 0.03, 'tin');
    const mass = getEntityMass(metal);
    heat.give(metal, mass * 228 * 212, 20);
    expect(heat.coreOf(metal.id)).toBeCloseTo(232, 3);
    heat.give(metal, mass * 59e3 * 0.5, 20);
    expect(heat.coreOf(metal.id)).toBeCloseTo(232, 3);
    expect(heat.meltedOf(metal.id)).toBeCloseTo(0.5, 3);
    heat.give(metal, mass * (59e3 * 0.5 + 228 * 100), 20);
    expect(heat.coreOf(metal.id)).toBeCloseTo(332, 3);
    expect(heat.meltedOf(metal.id)).toBe(1);
    heat.give(metal, -mass * (59e3 + 228 * 312), 20);
    expect(heat.coreOf(metal.id)).toBeCloseTo(20, 3);
    expect(heat.meltedOf(metal.id)).toBe(0);
  });
});

describe('hielo', () => {
  it('flota, y enfría el agua unas cuatro veces más que la misma agua a 0 °C', async () => {
    const beaker = put('chemistry.beaker', [0, 0.2, 0], { fill: 40 });
    const ice = put('chemistry.ice', [0, 0.45, 0], {}, false);
    const { game, run } = await play([beaker, ice]);
    const [volume, mass] = [game.mixtureOf(beaker)!.volume, getEntityMass(ice)];
    run(3);
    const surface = game.poseOf(ice.id)!.position[1];
    expect(surface).toBeGreaterThan(0.1);
    expect(run(400, () => game.isGone(ice.id))).toBeLessThan(400);
    const after = game.mixtureOf(beaker)!;
    expect(after.volume).toBeCloseTo(volume + mass, 2);
    const mixed = (20 * volume) / (volume + mass);
    const ratio = (20 - after.temperature) / (20 - mixed);
    expect(ratio).toBeGreaterThan(4);
    expect(ratio).toBeLessThan(6);
    expect(game.lost).toEqual([]);
  });

  it('con mucho hielo el agua se queda a 0 °C, y no baja más', async () => {
    const beaker = put('chemistry.beaker', [0, 0.1, 0], { radius: 0.08, height: 0.2, fill: 30 });
    const ice = put(
      'chemistry.ice',
      [0, 0.15, 0],
      { width: 0.09, height: 0.09, depth: 0.09 },
      false,
    );
    const { game, run } = await play([beaker, ice]);
    run(150);
    expect(game.isGone(ice.id)).toBe(false);
    const { temperature } = game.mixtureOf(beaker)!;
    expect(temperature).toBeGreaterThanOrEqual(-0.01);
    expect(temperature).toBeLessThan(3);
  }, 180_000);

  it('sin usarlo no se derrite, y fuera de un vaso deja un charco', async () => {
    const idle = put('chemistry.ice', [0, 0.035, 0], {}, false);
    const still = await play([idle], [], false);
    still.run(20);
    expect(still.game.meltOf(idle)).toBeNull();
    const ice = put('chemistry.ice', [0.24, 0.2, 0], { width: 0.03, height: 0.03, depth: 0.03 });
    const { game, run } = await play([put('chemistry.torch', [0, 0.2, 0]), ice]);
    expect(run(60, () => game.isGone(ice.id))).toBeLessThan(60);
    const [puddle] = [...game.thawed];
    expect(puddle!.spilt).toBeCloseTo(getEntityMass(ice), 3);
    expect(puddle!.at[1]).toBeCloseTo(0, 2);
  });
});

describe('metales', () => {
  it('en un crisol, el aluminio se para en 660 °C, toma su forma y queda un lingote', async () => {
    const outlet = put('electric.outlet', [3, 1, 2]);
    const furnace = put('chemistry.furnace', [0, 0.21, 0], { target: 1000 });
    const cord = createConnection('cord', outlet.id, furnace.id, { terminals: ['+', '+'] });
    const floor = 0.42 * 0.18;
    const crucible = put('chemistry.crucible', [0, floor + 0.051, 0], {}, false);
    const metal = cube([0, floor + 0.04, 0], 0.03, 'aluminium');
    const { game, world, run } = await play([outlet, furnace, crucible, metal], [cord]);
    const reached = run(600, () => (game.meltOf(metal)?.melted ?? 0) > 0);
    const melted = run(600, () => game.meltOf(metal)?.cast === true);
    expect(reached).toBeLessThan(600);
    expect(melted).toBeGreaterThan(5);
    expect(melted).toBeLessThan(600);
    expect(game.glowOf(metal.id)).toBeLessThan(670);
    expect(game.isGone(metal.id)).toBe(false);
    run(1);
    const { shapes, height } = game.castings.get(metal.id)!;
    const { shape } = shapes[0]!;
    expect(shape.kind === 'cylinder' && shape.radius).toBeLessThan(0.055);
    expect(volumeOf(shape)).toBeCloseTo(0.03 ** 3, 7);
    // Líquido no se puede coger; con su crisol, sí.
    expect(game.canCarry(metal)).toBe(false);
    expect(game.canCarry(crucible)).toBe(true);
    game.sync({
      ...world,
      controls: { [furnace.id]: 1 },
      running: world.running.filter((id) => id !== outlet.id),
    });
    expect(run(900, () => game.canCarry(metal))).toBeLessThan(900);
    expect(game.carry(metal.id, HAND)).toBe(true);
    expect(game.release([1, 0, 1])).toBe(true);
    run(1);
    expect(game.poseOf(metal.id)!.position[1]).toBeCloseTo(height / 2, 2);
  }, 180_000);

  it('el soplete funde estaño en el suelo; una máquina de acero no se deshace', async () => {
    const tin = cube([0.24, 0.2, 0], 0.03, 'tin', true);
    const { game, run } = await play([put('chemistry.torch', [0, 0.2, 0]), tin]);
    expect(run(120, () => game.meltOf(tin)?.cast === true)).toBeLessThan(120);
    run(2);
    expect(game.poseOf(tin.id)!.position[1]).toBeLessThan(0.02);
    const heat = new Heat();
    const heater = put('chemistry.heater', [0, 0, 0]);
    heat.give(heater, 1e9, 20);
    expect(heat.meltedOf(heater.id)).toBe(0);
  });
});
