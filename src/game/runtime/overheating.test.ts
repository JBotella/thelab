import { afterEach, describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { rescaleEntity } from '@/editor/transform';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity, listParts } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createSampleCircuits } from '@/game/level/sampleCircuits';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { enduranceOf } from '@/systems/thermal/endurance';
import { GameRuntime } from './GameRuntime';
import type { Heat } from './Heat';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(entities: readonly EntityRecord[], links: readonly ConnectionRecord[] = []) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: entities.map(({ id }) => id),
    controls: {},
    programs: {},
  };
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  const run = (seconds: number, until = () => false) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      game.advance(1 / 60, STILL);
      if (until()) return i / 60;
    }
    return Infinity;
  };
  const { heat } = game as unknown as { heat: Heat };
  return { game, run, heat };
}
/** Fija y del tamaño con el que sale en una mesa. */
const small = (type: string, position: Vec3): EntityRecord => {
  const entity = rescaleEntity(createEntity(type, { anchored: true }), 0.2);
  return { ...entity, transform: { ...entity.transform, position } };
};
const set = (heat: Heat, entity: EntityRecord, celsius: number) => heat.recast(entity, celsius, 0);

describe('avería por calor', () => {
  it('un soplete para un motor, y no se repara hasta que se enfría', async () => {
    const motor = small('motor.electric', [0.22, 0.2, 0]);
    const torch = createEntity('chemistry.torch', {
      anchored: true,
      transform: { position: [0, 0.2, 0] },
    });
    const { game, run, heat } = await play([motor, torch]);
    run(1);
    expect(game.outputSpin(motor.id)).toBeGreaterThan(5);
    const wait = run(300, () => game.isBroken(motor.id));
    expect(wait).toBeGreaterThan(5);
    expect(wait).toBeLessThan(300);
    expect(game.outputSpin(motor.id)).toBe(0);
    const [failure] = game.takeFailures();
    expect(failure).toMatchObject({ entity: motor.id });
    expect((failure as { celsius: number }).celsius).toBeGreaterThan(180);

    expect(game.repair(motor.id)).toBeGreaterThan(180);
    expect(game.isBroken(motor.id)).toBe(true);
    set(heat, motor, 60);
    expect(game.repair(motor.id)).toBeNull();
    run(0.5);
    expect(game.isBroken(motor.id)).toBe(false);
    expect(game.outputSpin(motor.id)).toBeGreaterThan(5);
  }, 180_000);

  it('un motor de gasolina gripado no arranca hasta repararlo', async () => {
    const engine = createEntity('motor.combustion', {
      anchored: true,
      transform: { position: [0, 0.25, 0] },
    });
    const { game, run, heat } = await play([engine]);
    run(1);
    expect(game.engineOf(engine.id)!.running).toBe(true);
    // Ya gripado, pero sin llegar a prender su gasolina.
    set(heat, engine, 265);
    run(0.5);
    expect(game.engineOf(engine.id)!.running).toBe(false);
    set(heat, engine, 90);
    game.repair(engine.id);
    run(0.5);
    expect(game.engineOf(engine.id)!.running).toBe(true);
  });

  it('una batería estropeada deja sin corriente a su bombilla, que aguanta más', async () => {
    const battery = createEntity('electric.battery', {
      anchored: true,
      transform: { position: [0, 0.2, 0] },
    });
    const bulb = createEntity('electric.bulb', {
      anchored: true,
      transform: { position: [1, 0.2, 0] },
    });
    const wires = [
      createConnection('wire', battery.id, bulb.id, { terminals: ['+', 'a'] }),
      createConnection('wire', battery.id, bulb.id, { terminals: ['-', 'b'] }),
    ];
    const { game, run, heat } = await play([battery, bulb], wires);
    run(0.5);
    expect(game.brightnessOf(bulb)).toBeGreaterThan(0.5);
    set(heat, bulb, 180);
    run(0.3);
    expect(game.isBroken(bulb.id)).toBe(false);
    set(heat, battery, 150);
    run(0.3);
    expect(game.isBroken(battery.id)).toBe(true);
    expect(game.brightnessOf(bulb)).toBeLessThan(0.01);
  });

  it('nada se estropea por funcionar', async () => {
    const { entities, connections } = createSampleCircuits();
    const extra = [
      small('motor.combustion', [3, 0.2, 3]),
      small('motor.electric', [4, 0.2, 3]),
      small('motor.servo', [5, 0.2, 3]),
    ];
    const { game, run } = await play([...entities, ...extra], connections);
    run(60);
    expect(game.takeFailures()).toEqual([]);
  }, 180_000);

  it('aguanta poco la electrónica, más un motor, y no se estropea lo que vive del calor', () => {
    const most = (type: string) => enduranceOf(createEntity(type));
    expect(most('automation.controller')).toBeLessThan(most('motor.electric')!);
    expect(most('motor.electric')).toBeLessThan(most('motor.combustion')!);
    for (const type of [
      'chemistry.heater',
      'chemistry.furnace',
      'electric.bulb',
      'primitive.box',
    ]) {
      expect(most(type)).toBeNull();
    }
    for (const { type } of listParts()) expect(most(type) ?? 100).toBeGreaterThanOrEqual(100);
  });
});
