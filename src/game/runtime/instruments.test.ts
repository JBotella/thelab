import { afterEach, describe, expect, it } from 'vitest';
import { quatFromEuler, type Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const part = (type: string, position: Vec3, options: EntityOptions = {}) =>
  createEntity(type, { anchored: true, ...options, transform: { position, ...options.transform } });
const wire = (a: EntityRecord, from: string, b: EntityRecord, to: string) =>
  createConnection('wire', a.id, b.id, { terminals: [from, to] });

let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(
  entities: EntityRecord[],
  links: ConnectionRecord[] = [],
  changes: Partial<WorldDocument> = {},
) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: [],
    controls: {},
    programs: {},
    ...changes,
  };
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, STILL);
  };
  const read = ({ id }: EntityRecord, key: string) =>
    game.gaugeOf(id)!.quantities.find((quantity) => quantity.key === key)!.value;
  return { game, world, run, read };
}

const cube = (side: number, position: Vec3, options: EntityOptions = {}) =>
  part('primitive.box', position, {
    anchored: false,
    materialId: 'steel',
    params: { width: side, height: side, depth: side },
    ...options,
  });
const STEEL = 7850;

describe('instrumentos de medida', () => {
  it('la balanza pesa lo mismo parada que en marcha, y en la Luna marca seis veces menos', async () => {
    const scale = part('measure.scale', [0, 0.045, 0]);
    const load = cube(0.1, [0, 0.14, 0]);
    const { game, world, run, read } = await play([scale, load]);
    const mass = STEEL * 0.001;
    run(2);
    expect(read(scale, 'mass')).toBeCloseTo(mass, 1);
    game.setPhase('running');
    run(3);
    expect(Math.abs(read(scale, 'mass')! / mass - 1)).toBeLessThan(0.01);
    game.sync({ ...world, simulation: { ...world.simulation, gravity: [0, -1.62, 0] } });
    run(3);
    expect(read(scale, 'mass')! / mass).toBeCloseTo(1.62 / 9.81, 2);
  });

  it('la tara pone a cero lo que hay encima', async () => {
    const scale = part('measure.scale', [0, 0.045, 0]);
    const { game, run, read } = await play([scale, cube(0.1, [0, 0.14, 0])]);
    game.setPhase('running');
    run(3);
    game.press(scale.id);
    run(0.2);
    game.press(null);
    run(0.5);
    expect(Math.abs(read(scale, 'mass')!)).toBeLessThan(0.02);
  });

  it('el dinamómetro marca el peso de lo que cuelga', async () => {
    const meter = part('measure.dynamometer', [0, 2, 0]);
    const load = cube(0.08, [0, 1.2, 0]);
    const rope = createConnection('rope', load.id, meter.id, {
      anchorA: [0, 0.04, 0],
      anchorB: [0, -0.15, 0],
    });
    const { game, run, read } = await play([meter, load], [rope]);
    game.setPhase('running');
    run(4);
    const weight = STEEL * 0.08 ** 3 * 9.81;
    expect(Math.abs(read(meter, 'force')! / weight - 1)).toBeLessThan(0.02);
  });

  it('dos barreras de luz miden g con algo que cae', async () => {
    // Tumbadas: lo que cae pasa entre los brazos sin tocar la base.
    const rotation = quatFromEuler(Math.PI / 2, 0, 0);
    const gates = [2.5, 1.5].map((y) =>
      part('measure.photogate', [0, y, -0.152], { params: { flag: 10 }, transform: { rotation } }),
    );
    const { game, run, read } = await play([...gates, cube(0.1, [0, 3, 0])]);
    game.setPhase('running');
    run(0.75);
    const [above, below] = gates.map((gate) => read(gate, 'speed')!) as [number, number];
    expect(gates.map((gate) => read(gate, 'count'))).toEqual([1, 1]);
    expect(read(gates[0]!, 'since')).toBeNull();
    const g = (below - above) / read(gates[1]!, 'since')!;
    expect(Math.abs(g / 9.81 - 1)).toBeLessThan(0.02);
  });

  it('el multímetro mide tensión, corriente y resistencia', async () => {
    const battery = part('electric.battery', [0, 0.2, 0]);
    const load = part('electric.resistor', [1, 0.2, 0]);
    const other = part('electric.resistor', [3, 0.2, 0], { params: { resistance: 470 } });
    const meter = (mode: number, x: number) =>
      part('measure.multimeter', [x, 0.6, 0], { params: { mode } });
    const [volts, amps, ohms] = [meter(0, 1), meter(1, 0), meter(2, 3)] as const;
    const links = [
      wire(battery, '+', amps, 'a'),
      wire(amps, 'b', load, 'a'),
      wire(load, 'b', battery, '-'),
      wire(volts, 'a', load, 'a'),
      wire(volts, 'b', load, 'b'),
      wire(ohms, 'a', other, 'a'),
      wire(ohms, 'b', other, 'b'),
    ];
    const { game, run, read } = await play([battery, load, other, volts, amps, ohms], links);
    game.setPhase('running');
    run(0.5);
    expect(read(volts, 'voltage')).toBeCloseTo(12, 1);
    expect(read(amps, 'current')).toBeCloseTo(1.2, 1);
    expect(Math.abs(read(ohms, 'resistance')! / 470 - 1)).toBeLessThan(0.01);
  });

  it('midiendo corriente sin nada que la frene, el multímetro se quema', async () => {
    const battery = part('electric.battery', [0, 0.2, 0]);
    const amps = part('measure.multimeter', [0, 0.6, 1], { params: { mode: 1 } });
    const links = [wire(battery, '+', amps, 'a'), wire(amps, 'b', battery, '-')];
    const { game, run } = await play([battery, amps], links);
    game.setPhase('running');
    run(2);
    expect(game.isBroken(amps.id)).toBe(true);
  });

  it('la pinza mide lo que quemaría un multímetro, y va sumando la energía', async () => {
    const battery = part('electric.battery', [0, 0.2, 0]);
    const bulb = part('electric.bulb', [3, 0.2, 0], { params: { power: 200 } });
    const clamp = part('measure.clamp', [0, 0.1, 0.6]);
    const far = part('measure.clamp', [0, 0.1, 5]);
    const links = [wire(battery, '+', bulb, 'a'), wire(bulb, 'b', battery, '-')];
    const { game, run, read, world } = await play([battery, bulb, clamp, far], links);
    run(0.5);
    expect(read(clamp, 'power')).toBeNull();
    expect(game.gaugeOf(clamp.id)!.status).toContain('parado');
    game.setPhase('running');
    run(10);
    const { voltage, current } = game.readingOf(battery.id)!;
    expect(read(clamp, 'current')).toBeGreaterThan(13);
    expect(read(clamp, 'power')).toBeCloseTo(-voltage * current, 0);
    expect(read(clamp, 'energy')! * 3600).toBeCloseTo(read(clamp, 'power')! * 10, -2);
    expect(game.isBroken(clamp.id)).toBe(false);
    expect(read(far, 'power')).toBeNull();
    expect(game.gaugeOf(far.id)!.status).toContain('1,5 m');
    game.sync({ ...world, connections: {} });
    run(0.1);
    expect(read(clamp, 'energy')).toBe(0);
  });

  it('el anemómetro mide el viento, de dónde viene y sus rachas, y dentro no le llega', async () => {
    const yard = part('measure.anemometer', [28, 0.7, 24]);
    const hall = part('measure.anemometer', [-9, 0.7, -1]);
    const simulation = { gravity: [0, -9.81, 0] as Vec3, wind: 6 };
    const { game, run, read, world } = await play([yard, hall], [], { simulation });
    run(1);
    expect(read(yard, 'speed')).toBeCloseTo(6);
    expect(read(yard, 'from')).toBeCloseTo(180);
    expect(game.gaugeOf(yard.id)!.status).toContain('sur');
    expect(read(hall, 'speed')).toBe(0);
    game.sync({ ...world, simulation: { ...simulation, gusts: 1 } });
    run(40);
    expect(Math.abs(read(yard, 'from')! - 180)).toBeGreaterThan(20);
    run(20);
    expect(read(yard, 'gust')).toBeGreaterThan(8);
    expect(read(yard, 'mean')).toBeLessThan(read(yard, 'gust')! - 1);
    game.sync({ ...world, simulation: { ...simulation, air: 0 } });
    run(0.1);
    expect(read(yard, 'speed')).toBe(0);
    expect(game.gaugeOf(yard.id)!.status).toContain('Sin aire');
  });

  it('el manómetro mide lo que pesa el agua que tiene encima', async () => {
    const tub = part('chemistry.beaker', [0, 0.5, 0], { params: { substance: 0 } });
    const meter = part('measure.manometer', [0, 0.65, 0]);
    const { run, read } = await play([tub, meter]);
    run(0.2);
    const depth = read(meter, 'depth')! / 100;
    expect(depth).toBeGreaterThan(0.005);
    expect(read(meter, 'gauge')).toBeCloseTo((1000 * 9.81 * depth) / 1000, 3);
    expect(read(meter, 'total')! - read(meter, 'gauge')!).toBeCloseTo(101.3, 1);
  });

  it('el medidor de distancia ve lo que tiene delante, y a qué velocidad se aleja', async () => {
    const meter = part('measure.rangefinder', [0, 1, 0]);
    const wall = part('primitive.box', [3, 1, 0]);
    const { run, read, world, game } = await play([meter, wall]);
    run(0.5);
    const face = 3 - wall.params.width! / 2 - 0.16 * 0.545;
    expect(read(meter, 'distance')).toBeCloseTo(face, 3);
    game.sync({ ...world, controls: { [meter.id]: 0 } });
    run(0.1);
    expect(read(meter, 'distance')).toBeNull();
  });
});
