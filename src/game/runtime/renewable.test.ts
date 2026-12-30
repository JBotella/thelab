import { afterEach, describe, expect, it } from 'vitest';
import { quatFromEuler, type Quat, type Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { SimulationRules } from '@/entities/simulation';
import type { EntityRecord } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
/** Donde da el sol que entra por el lucernario, y donde no. */
const SUNNY: Vec3 = [3, 0.5, 1];
const SHADY: Vec3 = [3, 0.5, 5];

const put = (type: string, position: Vec3, options: EntityOptions = {}, rotation?: Quat) =>
  createEntity(type, {
    anchored: true,
    ...options,
    transform: { position, ...(rotation && { rotation }) },
  });
const wire = (a: EntityRecord, from: string, b: EntityRecord, to: string) =>
  createConnection('wire', a.id, b.id, { terminals: [from, to] });
/** Una pieza con + y − alimenta una bombilla. */
const feed = (source: EntityRecord, bulb: EntityRecord) => [
  wire(source, '+', bulb, 'a'),
  wire(bulb, 'b', source, '-'),
];

let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(
  entities: EntityRecord[],
  links: ConnectionRecord[] = [],
  rules: Partial<SimulationRules> = {},
) {
  const world = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: [],
    controls: {},
    programs: {},
    simulation: { gravity: [0, -9.81, 0] as Vec3, ...rules },
  };
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  game.door.setOpen(rules.wind !== undefined);
  for (let i = 0; i < 200; i++) game.advance(1 / 60, STILL);
  game.setPhase('running');
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, STILL);
  };
  const change = (next: Partial<SimulationRules>) =>
    game.sync({ ...world, simulation: { ...world.simulation, ...next } });
  return { game, run, change };
}

describe('placa solar', () => {
  /** Lo que recibe y da una placa con una bombilla de 50 W. */
  async function measure(position: Vec3, sun = 1000, others: EntityRecord[] = [], tilt?: Quat) {
    const panel = put('electric.solar', position, {}, tilt);
    const bulb = put('electric.bulb', [6, 0.3, 1], { params: { power: 50 } });
    const { game, run } = await play([panel, bulb, ...others], feed(panel, bulb), { sun });
    run(0.5);
    const { light, voltage, current } = game.readingOf(panel.id)!;
    game.dispose();
    runtime = null;
    return { light: light!, power: -voltage * current };
  }

  it('da según la luz que recibe: al sol, a la sombra y de noche', async () => {
    const noon = await measure(SUNNY);
    expect(noon.light).toBeCloseTo(912, -1);
    expect(noon.power).toBeGreaterThan(50);
    expect((await measure(SUNNY, 500)).light).toBeCloseTo(noon.light / 2, 1);
    expect((await measure(SHADY)).power).toBeCloseTo(0, 5);
    expect((await measure(SUNNY, 0)).power).toBeCloseTo(0, 5);
  });

  it('mirando al sol recibe más, y del revés, nada', async () => {
    const facing = quatFromEuler(Math.atan2(10, 42.7), 0, -Math.atan2(15, 40));
    expect((await measure(SUNNY, 1000, [], facing)).light).toBeCloseTo(1000, -1);
    expect((await measure(SUNNY, 1000, [], quatFromEuler(Math.PI, 0, 0))).light).toBe(0);
  });

  it('lo opaco le hace sombra, y el vidrio, apenas', async () => {
    const lid = (materialId: 'wood' | 'glass') =>
      put('primitive.box', [3.2, 1, 1.1], {
        materialId,
        params: { width: 2, height: 0.02, depth: 1.2 },
      });
    expect((await measure(SUNNY, 1000, [lid('wood')])).light).toBe(0);
    expect((await measure(SUNNY, 1000, [lid('glass')])).light).toBeCloseTo(912 * 0.85, -1);
  });

  it('una lámpara cercana también la ilumina', async () => {
    const panel = put('electric.solar', SHADY);
    const lamp = put('electric.bulb', [3, 1, 5], { params: { power: 100 } });
    const battery = put('electric.battery', [6, 0.3, 5]);
    const bulb = put('electric.bulb', [5, 0.3, 5]);
    const { game, run } = await play(
      [panel, lamp, battery, bulb],
      [...feed(battery, lamp), ...feed(panel, bulb)],
    );
    run(0.5);
    expect(game.readingOf(panel.id)!.light).toBeGreaterThan(10);
    expect(game.readingOf(panel.id)!.light).toBeLessThan(40);
  });

  it('carga una batería de día, y de noche no se la gasta', async () => {
    const panel = put('electric.solar', SUNNY);
    const battery = put('electric.battery', [6, 0.3, 1], {
      params: { capacity: 0.03, charge: 50 },
    });
    const links = [wire(panel, '+', battery, '+'), wire(battery, '-', panel, '-')];
    const { game, run, change } = await play([panel, battery], links);
    const charge = () => game.readingOf(battery.id)!.charge!;
    run(5);
    const charged = charge();
    expect(charged).toBeGreaterThan(0.65);
    change({ sun: 0 });
    run(5);
    expect(charge()).toBeCloseTo(charged, 1);
  });
});

it('de noche, nublado o al atardecer, la placa da menos', async () => {
  const panel = put('electric.solar', [28, 0.5, 20]);
  const bulb = put('electric.bulb', [30, 0.3, 20]);
  const { game, run, change } = await play([panel, bulb], feed(panel, bulb));
  const light = (rules: Partial<SimulationRules>) => {
    change(rules);
    run(0.2);
    return game.readingOf(panel.id)!.light!;
  };
  const noon = light({ hour: 12 });
  const late = light({ hour: 18 });
  const cloudy = light({ hour: 12, clouds: 1 });
  expect(noon).toBeGreaterThan(850);
  expect(late).toBeLessThan(noon / 2);
  expect(late).toBeGreaterThan(20);
  expect(cloudy).toBeCloseTo(250, 0);
  expect(light({ hour: 23 })).toBe(0);
});

it('bajo techo, un cielo cubierto apenas alumbra', async () => {
  const panel = put('electric.solar', [-9, 0.5, -1]);
  const bulb = put('electric.bulb', [-7, 0.3, -1]);
  const { game, run } = await play([panel, bulb], feed(panel, bulb), { clouds: 1 });
  run(0.2);
  expect(game.readingOf(panel.id)!.light!).toBeLessThan(60);
});

describe('viento', () => {
  const facing = quatFromEuler(Math.PI / 2, 0, 0);

  /** Aerogenerador con una bombilla de 20 W: potencia que da tras unos segundos. */
  async function mill(rules: Partial<SimulationRules>, rotation = facing) {
    const generator = put('motor.electric', [3, 1.6, 1], {}, rotation);
    const at: Vec3 = rotation === facing ? [3, 1.6, 1.3] : [3, 1.9, 1];
    const blades = put('mechanics.blades', at, { anchored: false }, rotation);
    const bulb = put('electric.bulb', [6, 0.3, 1]);
    const links = [createConnection('hinge', blades.id, generator.id), ...feed(generator, bulb)];
    const { game, run } = await play([generator, blades, bulb], links, rules);
    run(8);
    const brightness = game.brightnessOf(bulb);
    game.dispose();
    runtime = null;
    return brightness;
  }

  it('gira las aspas y el generador da corriente: más cuanto más sopla', async () => {
    expect(await mill({ wind: 0 })).toBeCloseTo(0, 3);
    const breeze = await mill({ wind: 2.5 });
    expect(breeze).toBeLessThan(0.2);
    expect(await mill({ wind: 5 })).toBeGreaterThan(breeze * 7);
  });

  /** Lo que luce una bombilla de 200 W con un aerogenerador en el patio. */
  async function turbine(wind: number, yaw = 0, at: Vec3 = [28, 2, 24]) {
    const mill = put('electric.turbine', at, {}, quatFromEuler(0, yaw, 0));
    const bulb = put('electric.bulb', [at[0] + 2, 0.3, at[2]], { params: { power: 200 } });
    const { game, run } = await play([mill, bulb], feed(mill, bulb), { wind });
    run(20);
    const brightness = game.brightnessOf(bulb);
    const { voltage, current } = game.readingOf(mill.id)!;
    game.dispose();
    runtime = null;
    return { brightness, watts: -voltage * current };
  }

  it('un aerogenerador da corriente por sus cables, mire a donde mire', async () => {
    const [weak, good] = [await turbine(3), await turbine(6)];
    expect(weak.brightness).toBeLessThan(0.3);
    expect(good.brightness).toBeGreaterThan(0.7);
    expect((await turbine(6, 2.5)).watts).toBeCloseTo(good.watts, 0);
    expect((await turbine(0)).watts).toBeCloseTo(0, 3);
    // Bajo techo y lejos de la persiana no sopla.
    expect((await turbine(8, 0, [-9, 2, -1])).watts).toBeCloseTo(0, 3);
  });

  it('con viento que cambia, la bombilla luce en las rachas y se apaga en los ratos flojos', async () => {
    const mill = put('electric.turbine', [28, 2, 24]);
    const bulb = put('electric.bulb', [30, 0.3, 24], { params: { power: 200 } });
    const { game, run } = await play([mill, bulb], feed(mill, bulb), { wind: 4, gusts: 1 });
    const seen: number[] = [];
    for (let i = 0; i < 75; i++) {
      run(1);
      seen.push(game.brightnessOf(bulb));
    }
    expect(Math.max(...seen)).toBeGreaterThan(0.7);
    expect(Math.min(...seen.slice(15))).toBeLessThan(0.05);
  });

  it('un aerogenerador carga una batería, y sin viento no la gasta', async () => {
    const mill = put('electric.turbine', [28, 2, 24]);
    const battery = put('electric.battery', [30, 0.2, 24], {
      params: { capacity: 0.05, charge: 50 },
    });
    const links = [wire(mill, '+', battery, '+'), wire(battery, '-', mill, '-')];
    const { game, run, change } = await play([mill, battery], links, { wind: 7 });
    run(15);
    const charged = game.readingOf(battery.id)!.charge!;
    expect(charged).toBeGreaterThan(0.6);
    change({ wind: 0 });
    run(15);
    const kept = game.readingOf(battery.id)!.charge!;
    run(5);
    expect(game.readingOf(battery.id)!.charge!).toBeCloseTo(kept, 4);
  });

  /** Un cuadro con su batería, un aerogenerador y una bombilla de 200 W en cada salida que se diga. */
  async function house(wind: number, charge: number, outputs: readonly number[], watts = 200) {
    const board = put('electric.switchboard', [28, 0.65, 20]);
    const mill = put('electric.turbine', [28, 2, 24]);
    const battery = put('electric.battery', [30, 0.2, 20], { params: { capacity: 1, charge } });
    const bulbs = outputs.map((_, i) =>
      put('electric.bulb', [26 - i, 0.3, 20], { params: { power: watts } }),
    );
    const links = [
      wire(mill, '+', board, 'wind+'),
      wire(mill, '-', board, 'wind-'),
      wire(battery, '+', board, 'battery+'),
      wire(battery, '-', board, 'battery-'),
      ...bulbs.flatMap((bulb, i) => [
        wire(board, `out${outputs[i]}+`, bulb, 'a'),
        wire(bulb, 'b', board, `out${outputs[i]}-`),
      ]),
    ];
    const played = await play([board, mill, battery, ...bulbs], links, { wind });
    const gauge = () => played.game.gaugeOf(board.id)!;
    const read = (key: string) => gauge().quantities.find((q) => q.key === key)!.value!;
    return { ...played, board, mill, battery, bulbs, gauge, read };
  }

  it('el cuadro lleva las cuentas: lo que sobra carga la batería, y lo que falta sale de ella', async () => {
    const windy = await house(8, 50, [1]);
    windy.run(20);
    expect(windy.game.brightnessOf(windy.bulbs[0]!)).toBeGreaterThan(0.8);
    expect(windy.read('made')).toBeGreaterThan(windy.read('spent') + 50);
    expect(windy.read('level')).toBeGreaterThan(50);
    const { balance } = windy.gauge();
    const given = windy.game.readingOf(windy.battery.id)!;
    expect(balance!.charging / (given.voltage * given.current)).toBeCloseTo(1, 1);
    expect(balance!.left).toBeGreaterThan(0);
    windy.game.dispose();
    const calm = await house(3, 50, [1]);
    calm.run(20);
    expect(calm.read('made')).toBeLessThan(calm.read('spent'));
    expect(calm.read('level')).toBeLessThan(50);
  });

  it('con poca batería corta las salidas 2 y 3, y la 1 aguanta', async () => {
    const { game, run, bulbs, gauge } = await house(0, 21, [1, 2, 3], 100);
    run(1);
    expect(gauge().balance!.on).toEqual([true, true, true]);
    run(5);
    expect(gauge().balance!.on).toEqual([true, false, false]);
    expect(gauge().status).toContain('las salidas 2 y 3');
    expect(game.brightnessOf(bulbs[0]!)).toBeGreaterThan(0.5);
    expect(game.brightnessOf(bulbs[1]!)).toBeLessThan(0.01);
    run(75);
    expect(gauge().balance!.on).toEqual([false, false, false]);
  });

  it('un cortocircuito hace saltar el cuadro', async () => {
    const { game, run, board } = await house(0, 80, [1], 5000);
    run(3);
    expect(game.isBroken(board.id)).toBe(true);
  });

  it('nada se alimenta de la batería por una entrada', async () => {
    const { game, run, mill, read, gauge } = await house(0, 80, [1]);
    run(3);
    expect(Math.abs(game.readingOf(mill.id)!.current)).toBeLessThan(1e-3);
    expect(read('made')).toBeLessThan(0.01);
    expect(gauge().balance!.charging).toBeLessThan(-100);
  });

  it('con la persiana cerrada, dentro no sopla', async () => {
    const foam = put('primitive.box', [3, 0.5, 0], {
      anchored: false,
      materialId: 'foam',
      params: { width: 0.5, height: 1, depth: 0.5 },
    });
    const { game, run, change } = await play([foam]);
    change({ wind: 20 });
    run(2);
    expect(game.poseOf(foam.id)!.position[2]).toBeCloseTo(0, 2);
  });

  it('sin aire no hay viento, y de canto no las mueve', async () => {
    expect(await mill({ wind: 5, air: 0 })).toBeCloseTo(0, 3);
    expect(await mill({ wind: 5 }, quatFromEuler(0, 0, 0))).toBeCloseTo(0, 3);
  });

  it('un temporal se lleva la espuma y no la madera', async () => {
    const size = { width: 0.5, height: 1, depth: 0.5 };
    const box = (materialId: 'foam' | 'wood', x: number) =>
      put('primitive.box', [x, 0.5, 0], { anchored: false, materialId, params: size });
    const [foam, wood] = [box('foam', 3), box('wood', 5)];
    const { game, run } = await play([foam, wood], [], { wind: 20 });
    run(3);
    expect(game.poseOf(foam.id)!.position[2]).toBeLessThan(-1);
    expect(game.poseOf(wood.id)!.position[2]).toBeCloseTo(0, 2);
  });
});
