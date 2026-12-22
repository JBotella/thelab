import { afterEach, describe, expect, it } from 'vitest';
import { rotate, type Vec3 } from '@/core/math';
import { placePart } from '@/editor/mounting';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import { PLACES } from '@/entities/simulation';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { pinAt, strokeAt } from '@/systems/engines/strokes';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const part = (type: string, position: Vec3, params: PartParams = {}) =>
  createEntity(type, { params, anchored: true, transform: { position } });
/** Pieza ensartada en el eje de otra, como la coloca el jugador. */
function mount(type: string, target: EntityRecord, params: PartParams = {}) {
  const [x, y, z] = target.transform.position;
  const placed = placePart(
    createEntity(type, { params }),
    { target, point: [x, y + 0.5, z], normal: [0, 1, 0] },
    { yaw: 0, grid: null },
    [target],
  );
  return { piece: placed.entity, link: placed.connection! };
}
const pipe = (a: EntityRecord, from: string, b: EntityRecord, to: string) =>
  createConnection('pipe', a.id, b.id, { terminals: [from, to] });

let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(
  entities: EntityRecord[],
  links: ConnectionRecord[],
  extra: Partial<WorldDocument> = {},
) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: [],
    controls: {},
    programs: {},
    ...extra,
  };
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  game.setPhase('running');
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, STILL);
  };
  return { game, world, run };
}
const rpm = (spin: number) => (spin * 60) / (2 * Math.PI);

describe('turbina', () => {
  /** Depósito lleno a cierta altura, turbina abajo y otro depósito que recoge el agua. */
  async function dam(height: number, mounted = true) {
    const high = part('fluid.tank', [0, height + 0.45, 0], { radius: 1, fill: 100 });
    const turbine = part('fluid.turbine', [1.8, 0.12, 0]);
    const low = part('fluid.tank', [3.2, 0.45, 1], { radius: 0.5, fill: 0 });
    const wheel = mount('mechanics.wheel', turbine, { radius: 0.3, height: 0.1 });
    const links = [pipe(high, 'abajo', turbine, 'a'), pipe(turbine, 'b', low, 'abajo')];
    const { game, run } = await play(
      [high, turbine, low, ...(mounted ? [wheel.piece] : [])],
      mounted ? [...links, wheel.link] : links,
    );
    return { game, run, high, turbine, low };
  }

  it('el agua que baja la hace girar, y más deprisa cuanto más alto está el depósito', async () => {
    const spins: number[] = [];
    for (const height of [1, 4]) {
      const { game, run, turbine, low } = await dam(height);
      run(6);
      spins.push(game.outputSpin(turbine.id));
      expect(game.levelOf(low)).toBeGreaterThan(0.01);
      game.dispose();
    }
    runtime = null;
    expect(rpm(spins[0]!)).toBeGreaterThan(20);
    expect(spins[1]!).toBeGreaterThan(spins[0]! * 1.4);
  });

  it('no da más energía de la que pierde el agua', async () => {
    const { game, run, high, turbine } = await dam(3);
    let work = 0;
    const start = game.fluidOf(high.id)!.volume ?? 0;
    for (let i = 0; i < 300; i++) {
      run(1 / 60);
      work += game.fluidOf(turbine.id)!.power! / 60;
    }
    const litres = (start || Math.PI * 0.98 ** 2 * 0.88) - game.fluidOf(high.id)!.volume!;
    expect(work).toBeGreaterThan(0);
    expect(work).toBeLessThan(Math.abs(litres) * 1000 * 9.81 * 4);
  });

  it('sin nada en el eje, el agua apenas pasa', async () => {
    const { game, run, turbine } = await dam(3, false);
    run(2);
    expect(game.fluidOf(turbine.id)!.flow).toBeLessThan(2e-3);
  });

  it('con una correa a un motor, enciende una bombilla', async () => {
    const main = part('fluid.main', [0, 0.06, 0], { pressure: 1 });
    const turbine = part('fluid.turbine', [1, 0.12, 0]);
    const spout = part('fluid.spout', [2, 0.65, 0.5]);
    const motor = part('motor.electric', [1, 0.2, 1.5]);
    const driver = mount('mechanics.pulley', turbine);
    const driven = mount('mechanics.pulley', motor);
    const [x, , z] = driver.piece.transform.position;
    const y = driven.piece.transform.position[1];
    const lifted = {
      ...turbine,
      transform: {
        ...turbine.transform,
        position: [1, 0.12 + y - driver.piece.transform.position[1], 0] as Vec3,
      },
    };
    const pulley = {
      ...driver.piece,
      transform: { ...driver.piece.transform, position: [x, y, z] as Vec3 },
    };
    const bulb = part('electric.bulb', [2, 0.2, 2]);
    const { game, world, run } = await play(
      [main, lifted, spout, motor, pulley, driven.piece, bulb],
      [
        pipe(main, 'a', lifted, 'a'),
        pipe(lifted, 'b', spout, 'a'),
        driver.link,
        driven.link,
        createConnection('belt', pulley.id, driven.piece.id),
        createConnection('wire', motor.id, bulb.id, { terminals: ['+', 'a'] }),
        createConnection('wire', bulb.id, motor.id, { terminals: ['b', '-'] }),
      ],
    );
    run(6);
    expect(game.brightnessOf(bulb)).toBeGreaterThan(0.5);
    expect(game.isBroken(bulb.id)).toBe(false);
    // Con la presión de la calle gira demasiado deprisa y la quema.
    game.sync({
      ...world,
      entities: {
        ...world.entities,
        [main.id]: { ...main, params: { ...main.params, pressure: 3 } },
      },
    });
    run(6);
    expect(game.isBroken(bulb.id)).toBe(true);
  });
});

describe('motor de gasolina', () => {
  async function shop(extra: Partial<WorldDocument> = {}, params: PartParams = {}, throttle = 50) {
    const engine = part('motor.combustion', [0, 0.25, 0], params);
    const wheel = mount('mechanics.wheel', engine);
    const played = await play([engine, wheel.piece], [wheel.link], {
      controls: { [engine.id]: throttle },
      ...extra,
    });
    return { ...played, engine };
  }

  it('gira a la velocidad que pide el acelerador y gasta gasolina', async () => {
    const { game, world, run, engine } = await shop();
    run(4);
    expect(rpm(game.outputSpin(engine.id))).toBeCloseTo(150, -1);
    game.sync({ ...world, controls: { [engine.id]: 100 } });
    run(6);
    expect(rpm(game.outputSpin(engine.id))).toBeCloseTo(300, -1.2);
    const { fuel, co2 } = game.engineOf(engine.id)!;
    expect(fuel).toBeLessThan(1);
    // 2,3 kg de CO₂ por litro.
    expect(co2 / (1 - fuel)).toBeCloseTo(2.3, 5);
    game.sync({ ...world, controls: { [engine.id]: 0 } });
    run(20);
    expect(rpm(game.outputSpin(engine.id))).toBeLessThan(5);
  });

  it('sin nada en el eje también está en marcha', async () => {
    const engine = part('motor.combustion', [0, 0.25, 0]);
    const { game, run } = await play([engine], []);
    run(1);
    const reading = game.engineOf(engine.id)!;
    expect(reading.running).toBe(true);
    expect(rpm(reading.speed)).toBeCloseTo(150, 0);
  });

  it('un engranaje grande cabe en su eje sin tocar el motor', async () => {
    const engine = part('motor.combustion', [0, 0.25, 0]);
    const gear = mount('mechanics.gear', engine, { teeth: 24 });
    const { game } = await play([engine], []);
    game.setPhase('stopped');
    expect(game.overlapOf([gear.piece], [gear.link])).toBeNull();
  });

  it('se para al quedarse sin gasolina', async () => {
    const { game, run, engine } = await shop({}, { fuel: 0.001 });
    run(3);
    expect(game.outputSpin(engine.id)).toBeGreaterThan(5);
    run(40);
    expect(game.engineOf(engine.id)!.fuel).toBe(0);
    expect(rpm(game.outputSpin(engine.id))).toBeLessThan(5);
  });

  it('el transparente explota una vez cada dos vueltas, como dice su ficha', async () => {
    const engine = part('motor.cutaway', [0, 0.3, 0]);
    const { game, run } = await play([engine], [], { controls: { [engine.id]: 25 } });
    let [explosions, before] = [0, 0];
    for (let i = 0; i < 600; i++) {
      run(0.1);
      const stroke = strokeAt(game.engineOf(engine.id)!.angle);
      if (stroke === 2 && before !== 2) explosions++;
      before = stroke;
    }
    expect(explosions).toBe(5);
  });

  it('el cigüeñal del transparente gira con lo que lleva en el eje, y hacia el mismo lado', async () => {
    const engine = part('motor.cutaway', [0, 0.3, 0]);
    const wheel = mount('mechanics.wheel', engine, { radius: 0.2, height: 0.05 });
    const { game, run } = await play([engine, wheel.piece], [wheel.link]);
    const size = { crank: 1, rod: 3 };
    for (let i = 0; i < 8; i++) {
      run(0.4);
      const [x, , z] = rotate(game.poseOf(wheel.piece.id)!.rotation, [1, 0, 0]);
      const [px, pz] = pinAt(game.engineOf(engine.id)!.angle, size);
      expect(Math.hypot(x - px, z - pz)).toBeLessThan(0.1);
    }
    expect(game.engineOf(engine.id)!.angle).toBeGreaterThan(2);
  });

  const hose = (a: EntityRecord, b: EntityRecord) =>
    createConnection('hose', a.id, b.id, { terminals: ['fuel', 'fuel'] });

  it('una manguera lo mantiene en marcha mientras quede en el bidón', async () => {
    const engine = part('motor.combustion', [0, 0.25, 0], { fuel: 0.001 });
    const can = part('fuel.can', [1, 0.19, 0]);
    const { game, run } = await play([engine, can], [hose(engine, can)]);
    const total = () => game.fuelOf(engine)!.litres + game.fuelOf(can)!.litres;
    const before = total();
    run(40);
    expect(game.engineOf(engine.id)!.running).toBe(true);
    expect(game.fuelOf(engine)!.litres).toBeGreaterThan(0.95);
    // No se pierde ni una gota: lo que falta se ha quemado.
    const burnt = game.engineOf(engine.id)!.co2 / 2.3;
    expect(total() + burnt).toBeCloseTo(before, 6);
  });

  it('dos bidones unidos igualan su nivel', async () => {
    const [full, empty] = [
      part('fuel.can', [0, 0.19, 0]),
      part('fuel.can', [1, 0.19, 0], { fill: 0 }),
    ];
    const { game, run } = await play([full, empty], [hose(full, empty)]);
    run(20);
    expect(game.fuelOf(full)!.litres).toBeCloseTo(game.fuelOf(empty)!.litres, 2);
  });

  it('se reposta de un bidón cercano, no de uno lejano', async () => {
    const engine = part('motor.combustion', [0, 0.25, 0], { fuel: 0 });
    const far = part('fuel.can', [6, 0.19, 0]);
    const { game, world, run } = await play([engine, far], []);
    expect(game.refuel(engine.id)).toBe(0);
    const near = part('fuel.can', [1.5, 0.19, 0]);
    game.sync({ ...world, entities: { ...world.entities, [near.id]: near } });
    const had = game.fuelOf(near)!.litres;
    expect(game.refuel(engine.id)).toBeCloseTo(1);
    expect(game.fuelOf(near)!.litres).toBeCloseTo(had - 1);
    run(1);
    expect(game.engineOf(engine.id)!.running).toBe(true);
  });

  it('apagarlo y encenderlo no lo llena; reiniciar, sí', async () => {
    const engine = part('motor.combustion', [0, 0.25, 0], { fuel: 0.5 });
    const { game, world, run } = await play([engine], []);
    game.setPhase('stopped');
    expect(game.fuelOf(engine)!.litres).toBe(0.5);
    const on = { ...world, running: [engine.id] };
    game.sync(on);
    run(20);
    const left = game.fuelOf(engine)!.litres;
    expect(left).toBeLessThan(0.5);
    game.sync({ ...world, running: [] });
    run(5);
    expect(game.isActive(engine.id)).toBe(false);
    expect(game.fuelOf(engine)!.litres).toBeCloseTo(left, 3);
    game.restart();
    expect(game.fuelOf(engine)!.litres).toBe(0.5);
  });

  it('en la Luna no arranca: no hay aire', async () => {
    const simulation = PLACES.find(({ name }) => name === 'Luna')!.rules;
    const { game, run, engine } = await shop({ simulation });
    run(3);
    expect(game.outputSpin(engine.id)).toBeLessThan(0.1);
    expect(game.engineOf(engine.id)).toMatchObject({ choked: true, fuel: 1 });
  });
});
