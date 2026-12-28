import { afterEach, describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { createConnection } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import type { Failure } from '@/systems/electricity/Circuit';
import { extinguisherOf } from '@/systems/thermal/extinguisher';
import type { Heat } from './Heat';
import { GameRuntime, type Bang } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

const put = (type: string, position: Vec3, params: PartParams = {}) =>
  createEntity(type, { params, anchored: true, transform: { position } });
const loaded = (agent: number) =>
  extinguisherOf(createEntity('chemistry.extinguisher', { params: { agent } }))!;
const [CO2, WATER] = [loaded(0), loaded(1)];

/** Un motor con su fuente, a los que se les puede echar el extintor. */
async function powered(source: EntityRecord, voltage: number) {
  const motor = put('motor.electric', [0, 1, 0], { voltage });
  const cord = createConnection('cord', source.id, motor.id, { terminals: ['+', '+'] });
  const world: WorldDocument = {
    ...createStarterWorld(),
    entities: { [source.id]: source, [motor.id]: motor },
    connections: { [cord.id]: cord },
    running: [source.id, motor.id],
    controls: {},
    programs: {},
  };
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  const failures: Failure[] = [];
  const bangs: Bang[] = [];
  const run = (seconds: number, until = () => false) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      game.advance(1 / 60, STILL);
      failures.push(...game.takeFailures());
      bangs.push(...game.takeBangs());
      if (until()) return i / 60;
    }
    return Infinity;
  };
  const spray = (model: typeof CO2, seconds: number, target = motor) => {
    const [x, y, z] = target.transform.position;
    game.aimExtinguisher(model, [x, y, z + 1.2], [0, 0, -1], true);
    run(seconds);
    game.aimExtinguisher(null);
  };
  const { heat } = game as unknown as { heat: Heat };
  return { game, run, spray, motor, failures, bangs, heat };
}
const outlet = () => put('electric.outlet', [2, 1, 0]);

describe('agua y electricidad', () => {
  it('a 230 V se cortocircuita y salta el enchufe; no aguanta rearmado hasta que se seca', async () => {
    const mains = outlet();
    const { game, run, spray, motor, failures } = await powered(mains, 230);
    run(1);
    expect(game.outputSpin(motor.id)).toBeGreaterThan(5);
    spray(WATER, 0.5);
    // Un enchufe tarda un par de segundos en saltar.
    run(3);
    expect(failures).toContainEqual({ entity: motor.id, wet: true });
    expect(game.isBroken(motor.id)).toBe(true);
    expect(game.isBroken(mains.id)).toBe(true);

    // Aún mojado, vuelve a pasar.
    game.repair(motor.id);
    game.repair(mains.id);
    run(3);
    expect(game.isBroken(mains.id)).toBe(true);

    run(20);
    expect(game.wetnessOf(motor.id)).toBe(0);
    game.repair(motor.id);
    game.repair(mains.id);
    run(3);
    expect(game.isBroken(mains.id)).toBe(false);
    expect(game.outputSpin(motor.id)).toBeGreaterThan(5);
  });

  it('con CO₂ no pasa nada', async () => {
    const { game, run, spray, motor, failures } = await powered(outlet(), 230);
    run(1);
    spray(CO2, 2);
    run(1);
    expect(failures).toEqual([]);
    expect(game.outputSpin(motor.id)).toBeGreaterThan(5);
  });

  it('a 12 V el motor sigue girando', async () => {
    const { game, run, spray, motor, failures } = await powered(
      put('electric.battery', [2, 1, 0]),
      12,
    );
    run(1);
    spray(WATER, 1);
    run(2);
    expect(game.wetnessOf(motor.id)).toBeGreaterThan(0);
    expect(failures).toEqual([]);
    expect(game.outputSpin(motor.id)).toBeGreaterThan(5);
  });
});

describe('aparatos que arden', () => {
  it('muy caliente prende y se quema por dentro, sin desaparecer; no se repara mientras arde', async () => {
    const { game, run, motor, bangs, heat } = await powered(outlet(), 230);
    run(0.5);
    heat.recast(motor, 400, 0);
    run(0.5);
    expect(game.burnOf(motor.id)?.burning).toBe(true);
    heat.recast(motor, 20, 0);
    expect(game.repair(motor.id)).toBeGreaterThan(100);
    expect(run(95, () => bangs.length > 0)).toBeLessThan(95);
    expect(bangs.map(({ kind }) => kind)).toEqual(['charred']);
    expect(game.isGone(motor.id)).toBe(false);
    expect(game.isBroken(motor.id)).toBe(true);
    run(1);
    expect(game.burnOf(motor.id)?.burning ?? false).toBe(false);
    expect(game.repair(motor.id)).toBeNull();
    run(3);
    expect(game.outputSpin(motor.id)).toBeGreaterThan(5);
  });

  it('el CO₂ lo apaga, y no vuelve a prender', async () => {
    const { game, run, spray, motor, bangs, heat } = await powered(outlet(), 230);
    run(0.5);
    heat.recast(motor, 400, 0);
    run(0.5);
    heat.recast(motor, 20, 0);
    spray(CO2, 2);
    expect(bangs.map(({ kind }) => kind)).toEqual(['out']);
    run(10);
    expect(game.burnOf(motor.id)?.burning).toBe(false);
  });
});
