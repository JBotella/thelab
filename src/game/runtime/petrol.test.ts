import { afterEach, describe, expect, it } from 'vitest';
import { compose, quatFromEuler, IDENTITY_TRANSFORM, type Vec3 } from '@/core/math';
import { placePart } from '@/editor/mounting';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity, getPart, type EntityOptions } from '@/entities/registry';
import { PLACES } from '@/entities/simulation';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';
import { GATE } from '@/game/level/road';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { extinguisherOf } from '@/systems/thermal/extinguisher';
import { torchOf } from '@/systems/thermal/furnace';
import { GameRuntime, type Bang } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const TORCH = torchOf(createEntity('chemistry.torch'))!;
const EARTH = createStarterWorld().simulation;
const MOON = { ...EARTH, ...PLACES.find(({ name }) => name === 'Luna')!.rules };

let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(
  entities: EntityRecord[],
  {
    simulation = EARTH as WorldDocument['simulation'],
    running = entities.map(({ id }) => id),
    controls = {} as WorldDocument['controls'],
    links = [] as ConnectionRecord[],
  } = {},
) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    simulation,
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running,
    controls,
    programs: {},
  };
  runtime?.dispose();
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  const bangs: Bang[] = [];
  const run = (seconds: number, until = () => false) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      game.advance(1 / 60, STILL);
      bangs.push(...game.takeBangs());
      if (until()) return i / 60;
    }
    return Infinity;
  };
  /** Con el soplete en la mano, a 40 cm de un punto y desde un lado. */
  const heat = (at: Vec3, from: Vec3 = [-0.4, 0, 0]) => {
    const away = Math.hypot(...from);
    const eye: Vec3 = [at[0] + from[0], at[1] + from[1], at[2] + from[2]];
    game.aimTorch(TORCH, eye, [-from[0] / away, -from[1] / away, -from[2] / away], true);
  };
  const kinds = () => bangs.map(({ kind }) => kind);
  return { game, world, run, bangs, heat, kinds };
}
const put = (type: string, position: Vec3, params: PartParams = {}, options: EntityOptions = {}) =>
  createEntity(type, { params, anchored: true, ...options, transform: { position } });
const can = (position: Vec3, fill = 100) => put('fuel.can', position, { fill });
const plank = (position: Vec3) =>
  put('primitive.box', position, { width: 0.2, height: 0.2, depth: 0.2 }, { materialId: 'wood' });

describe('bidón de gasolina', () => {
  it('prende con el soplete, arde unos segundos y revienta en una bola de fuego', async () => {
    const target = can([0, 1, 0]);
    // Uno al alcance de la bola, y otro lejos.
    const [near, far] = [plank([0, 1, 1.5]), plank([0, 1, 5])];
    const { game, run, bangs, heat, kinds } = await play([target, near, far]);
    heat([-0.15, 0.95, 0]);
    const lit = run(10, () => game.burnOf(target.id)?.burning === true);
    expect(lit).toBeGreaterThan(1);
    game.aimTorch(null);
    expect(run(20, () => game.isGone(target.id))).toBeGreaterThan(5);
    expect(kinds()).toEqual(['petrol']);
    expect(bangs[0]!.size).toBeGreaterThan(1.5);
    run(1);
    expect(game.burnOf(near.id)?.burning).toBe(true);
    expect(game.burnOf(far.id)?.burning ?? false).toBe(false);
  });

  it('casi vacío explota al momento, y empuja más que lleno; seco no hace nada', async () => {
    const blow = async (fill: number) => {
      const target = can([0, 1, 0], fill);
      const { game, run, bangs, heat } = await play([target]);
      heat([-0.15, 0.95, 0]);
      run(15, () => game.isGone(target.id));
      return { bang: bangs[0], lasted: game.burnOf(target.id)?.burnt };
    };
    const [full, dregs, dry] = [await blow(100), await blow(1), await blow(0)];
    expect(dregs.bang!.energy).toBeGreaterThan(full.bang!.energy * 3);
    expect(dregs.bang!.size).toBeLessThan(full.bang!.size / 3);
    expect(dry.bang).toBeUndefined();
  });

  it('un bidón que revienta prende al de al lado', async () => {
    const [first, second] = [can([0, 1, 0]), can([1.2, 1, 0])];
    const { game, run, heat, kinds } = await play([first, second]);
    heat([-0.15, 0.95, 0]);
    run(14, () => game.isGone(first.id));
    game.aimTorch(null);
    run(12, () => game.isGone(second.id));
    expect(kinds()).toEqual(['petrol', 'petrol']);
  });

  it('en la Luna no arde: no hay aire', async () => {
    const target = can([0, 1, 0]);
    const { game, run, kinds } = await play([target], { simulation: MOON });
    const acetylene = torchOf(createEntity('chemistry.torch', { params: { gas: 1 } }))!;
    game.aimTorch(acetylene, [-0.55, 0.95, 0], [1, 0, 0], true);
    run(6);
    expect(kinds()).toEqual([]);
    expect(game.burnOf(target.id)?.burning ?? false).toBe(false);
  });

  it('al volver a su sitio está otra vez como se construyó', async () => {
    const target = can([0, 1, 0]);
    const { game, run, heat } = await play([target]);
    heat([-0.15, 0.95, 0]);
    run(15, () => game.isGone(target.id));
    game.aimTorch(null);
    game.restoreLost();
    expect(game.isGone(target.id)).toBe(false);
    const { litres, capacity } = game.fuelOf(target)!;
    expect(litres).toBeCloseTo(capacity, 6);
  });
});

describe('depósito de un motor', () => {
  const engine = (fuel = 1) => put('motor.combustion', [0, 1, 0], { fuel });

  it('tarda más que un bidón, y al reventar el motor se queda averiado y sin gasolina', async () => {
    const target = engine();
    const { game, run, heat, kinds } = await play([target]);
    run(1);
    expect(game.engineOf(target.id)!.running).toBe(true);
    heat([-0.2, 1, 0]);
    const lit = run(15, () => game.burnOf(target.id)?.burning === true);
    expect(lit).toBeGreaterThan(4);
    game.aimTorch(null);
    run(12, () => kinds().length > 0);
    expect(kinds()).toEqual(['petrol']);
    expect(game.isGone(target.id)).toBe(false);
    expect(game.isBroken(target.id)).toBe(true);
    expect(game.fuelOf(target)!.litres).toBe(0);
    run(1);
    expect(game.engineOf(target.id)!.running).toBe(false);
    expect(game.burnOf(target.id)).toBeNull();
    // Se puede reparar enseguida.
    expect(game.repair(target.id)).toBeNull();
    expect(game.isBroken(target.id)).toBe(false);
  });

  it('sin gasolina no arde, y en marcha tampoco', async () => {
    const dry = engine(0);
    const { run, heat, kinds } = await play([dry]);
    heat([-0.2, 1, 0]);
    run(12);
    expect(kinds()).toEqual([]);
    const working = engine();
    const normal = await play([working]);
    normal.run(20);
    expect(normal.kinds()).toEqual([]);
    expect(normal.game.isBroken(working.id)).toBe(false);
  });
});

describe('chorro de un cohete', () => {
  /** Tumbado y soldado a un bloque que pesa: empuja sin irse lejos. */
  const firing = async (others: EntityRecord[], power = 100) => {
    const rocket = createEntity('motor.rocket', {
      transform: { position: [0, 1, 0], rotation: quatFromEuler(0, 0, -Math.PI / 2) },
    });
    const block = createEntity('primitive.box', {
      params: { width: 1.5, height: 1.5, depth: 1.5 },
      transform: { position: [1.1, 0.75, 0] },
    });
    const links = [createConnection('weld', rocket.id, block.id)];
    const scene = await play([rocket, block, ...others], {
      links,
      controls: { [rocket.id]: power },
    });
    return { rocket, ...scene };
  };

  it('prende al momento lo que tiene detrás, y no lo que está más lejos o a un lado', async () => {
    const at = (x: number, z = 0) => plank([x, 1, z]);
    const [near, far, aside] = [at(-0.65), at(-2.5), at(-0.65, 1)];
    const { game, run } = await firing([near, far, aside]);
    run(0.5);
    expect(game.burnOf(near.id)?.burning).toBe(true);
    for (const { id } of [far, aside]) expect(game.burnOf(id)?.burning ?? false).toBe(false);
  });

  it('calienta el metal mucho más que un soplete', async () => {
    const steel = put(
      'primitive.box',
      [-0.6, 1, 0],
      { width: 0.1, height: 0.1, depth: 0.1 },
      { materialId: 'steel' },
    );
    const { game, run } = await firing([steel]);
    run(2);
    const jet = game.glowOf(steel.id);
    const same = await play([steel]);
    same.heat([-0.65, 1, 0]);
    same.run(2);
    expect(jet - 20).toBeGreaterThan((same.game.glowOf(steel.id) - 20) * 3);
  });

  it('hace reventar un bidón', async () => {
    const target = can([-0.65, 1, 0], 1);
    const { run, kinds } = await firing([target]);
    run(1);
    expect(kinds()).toEqual(['petrol']);
  });
});

describe('extintor', () => {
  const loaded = (agent: number) =>
    extinguisherOf(createEntity('chemistry.extinguisher', { params: { agent } }))!;
  const [CO2, WATER] = [loaded(0), loaded(1)];
  /** Una pieza que arde, a la que se le echa el extintor desde un metro. */
  const fight = async (target: EntityRecord, model: typeof CO2, burnsFor = 0, away = 1) => {
    const scene = await play([target]);
    const { game, run, heat } = scene;
    const { position } = target.transform;
    heat([position[0] - 0.1, position[1], position[2]]);
    const isBurning = () => game.burnOf(target.id)?.burning === true;
    expect(run(15, isBurning)).toBeLessThan(15);
    game.aimTorch(null);
    run(burnsFor);
    game.aimExtinguisher(model, [position[0] - away, position[1], position[2]], [1, 0, 0], true);
    const lasted = run(3, () => !isBurning());
    game.aimExtinguisher(null);
    return { ...scene, isBurning, lasted };
  };
  const log = () => plank([0, 1, 0]);

  it('el CO₂ apaga la madera, pero sus brasas vuelven a prender; el agua la apaga del todo', async () => {
    const gas = await fight(log(), CO2, 8);
    expect(gas.lasted).toBeGreaterThan(0.5);
    expect(gas.lasted).toBeLessThan(2);
    expect(gas.kinds()).toEqual(['embers']);
    expect(gas.run(10, gas.isBurning)).toBeLessThan(10);
    const water = await fight(log(), WATER, 8);
    expect(water.lasted).toBeLessThan(2);
    expect(water.kinds()).toEqual(['out']);
    expect(water.run(15, water.isBurning)).toBe(Infinity);
  });

  it('el CO₂ apaga un bidón antes de que reviente; con agua sale ardiendo', async () => {
    const gas = await fight(can([0, 1, 0]), CO2, 2);
    gas.run(12);
    expect(gas.kinds()).toEqual(['out']);
    const water = await fight(can([0, 1, 0]), WATER, 2);
    expect(water.bangs.map(({ kind, water: wet }) => [kind, wet])).toEqual([['petrol', true]]);
  });

  it('no llega más allá de su alcance', async () => {
    const far = await fight(log(), CO2, 0, 3.5);
    expect(far.lasted).toBe(Infinity);
    expect((await fight(log(), WATER, 0, 3.5)).lasted).toBeLessThan(2);
  });

  it('el agua enfría una pieza al rojo mucho antes que el CO₂', async () => {
    const cooled = async (model: typeof CO2) => {
      const steel = put(
        'primitive.box',
        [0, 1, 0],
        { width: 0.05, height: 0.05, depth: 0.05 },
        { materialId: 'steel' },
      );
      const { game, run, heat } = await play([steel]);
      heat([-0.025, 1, 0]);
      run(40);
      game.aimTorch(null);
      const before = game.glowOf(steel.id);
      game.aimExtinguisher(model, [-1, 1, 0], [1, 0, 0], true);
      run(4);
      return [before, game.glowOf(steel.id)] as const;
    };
    const [[hot, gas], [, water]] = [await cooled(CO2), await cooled(WATER)];
    expect(hot).toBeGreaterThan(80);
    expect(water).toBeLessThan(40);
    expect(gas).toBeGreaterThan(water + 20);
  });
});

describe('cohete y fuego', () => {
  // En la carretera, de pie: fijo no se movería, y bajo techo chocaría.
  const standing = (x = 0) =>
    placePart(
      createEntity('motor.rocket'),
      { target: null, point: [GATE.x + x, 0, 1000], normal: [0, 1, 0] },
      { yaw: 0, grid: null },
      [],
    ).entity;
  const at = ({ transform }: EntityRecord, y: number) =>
    compose(transform, { ...IDENTITY_TRANSFORM, position: [0, y, 0] }).position;
  const { nozzle } = getPart('motor.rocket').rocket!(standing().params);

  it('se enciende con la llama en la tobera, no por fuera, y ya no se apaga', async () => {
    const outside = standing();
    const aside = await play([outside], { controls: { [outside.id]: 0 } });
    aside.heat(at(outside, 0.1));
    aside.run(6);
    expect(aside.game.rocketOf(outside.id)!.power).toBe(0);

    const target = standing();
    const { game, run, heat, kinds } = await play([target], { controls: { [target.id]: 0 } });
    heat(at(target, nozzle + 0.02));
    const lit = run(6, () => game.rocketOf(target.id)!.power > 0);
    expect(lit).toBeGreaterThan(1);
    expect(lit).toBeLessThan(4);
    expect(kinds()).toEqual(['rocket']);
    game.aimTorch(null);
    // 4 kg a 1500 N duran algo más de cinco segundos.
    run(2);
    expect(game.rocketOf(target.id)!.power).toBe(1);
    run(5);
    expect(game.rocketOf(target.id)).toEqual({ left: 0, power: 0 });
  });

  it('parado, el fuego pide que se ponga en marcha', async () => {
    const target = standing();
    const { game, run, heat } = await play([target], { running: [] });
    heat(at(target, nozzle + 0.02));
    const asked: string[] = [];
    run(5, () => {
      asked.push(...game.takeStirred());
      return asked.length > 0;
    });
    expect(asked).toContain(target.id);
  });

  it('lo enciende un bidón que revienta a su lado', async () => {
    const target = standing(1.2);
    const petrol = can([GATE.x, 0.4, 1000]);
    const { game, run, heat, kinds } = await play([petrol, target], {
      controls: { [target.id]: 0 },
    });
    heat([GATE.x - 0.15, 0.35, 1000]);
    run(15, () => game.isGone(petrol.id));
    run(0.5);
    expect(kinds()).toEqual(['petrol', 'rocket']);
  });
});
