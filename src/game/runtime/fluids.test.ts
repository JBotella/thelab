import { afterEach, describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { placePart } from '@/editor/mounting';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { getEntityMass } from '@/entities/mass';
import { createEntity } from '@/entities/registry';
import { jammedPieces } from '@/systems/mechanics/jams';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };

const part = (type: string, position: Vec3, params: PartParams = {}) =>
  createEntity(type, { params, anchored: true, transform: { position } });
const pipe = (a: EntityRecord, from: string, b: EntityRecord, to: string, diameter = 60) => ({
  ...createConnection('pipe', a.id, b.id, { terminals: [from, to] }),
  params: { diameter },
});
const cord = (a: EntityRecord, from: string, b: EntityRecord, to: string): ConnectionRecord =>
  createConnection('cord', a.id, b.id, { terminals: [from, to] });

let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(
  entities: EntityRecord[],
  links: ConnectionRecord[],
  { running = [entities[0]!], controls = {} }: { running?: EntityRecord[]; controls?: object } = {},
) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: running.map(({ id }) => id),
    controls: controls as WorldDocument['controls'],
    programs: {},
  };
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, STILL);
  };
  const volume = (tank: EntityRecord) => game.fluidOf(tank.id)!.volume!;
  return { game, world, run, volume };
}

describe('fluidos', () => {
  it('dos depósitos comunicados se igualan sin perder agua', async () => {
    const full = part('fluid.tank', [0, 1, 0], { fill: 90 });
    const empty = part('fluid.tank', [1.5, 1, 0], { fill: 10 });
    const { game, run, volume } = await play([full, empty], [pipe(full, 'abajo', empty, 'abajo')]);
    run(1 / 60);
    const total = volume(full) + volume(empty);
    run(60);
    expect(game.levelOf(full)).toBeCloseTo(0.5, 2);
    expect(game.levelOf(empty)).toBeCloseTo(0.5, 2);
    expect(volume(full) + volume(empty)).toBeCloseTo(total, 6);
  });

  it('el caudal sigue la ley de Torricelli', async () => {
    const tank = part('fluid.tank', [0, 2, 0], { fill: 100, radius: 1, height: 1.02 });
    const spout = part('fluid.spout', [1.5, 0.65, 0], { radius: 0.03 });
    const { game, run } = await play([tank, spout], [pipe(tank, 'abajo', spout, 'a', 70)]);
    run(0.5);
    const [jet] = game.jets;
    const head = 2 - 0.51 + 0.02 + 1 * game.levelOf(tank) - jet!.from[1];
    // Velocidad ideal por el área de la punta: las pérdidas de la tubería quitan una parte.
    const ideal = Math.sqrt(2 * 9.81 * head) * Math.PI * (0.03 * 0.8) ** 2;
    expect(jet!.flow / ideal).toBeGreaterThan(0.6);
    expect(jet!.flow / ideal).toBeLessThan(1);
  });

  it('un caño llena el depósito que tiene debajo, y lo que no cabe se derrama', async () => {
    const main = part('fluid.main', [0, 0.06, 0]);
    const spout = part('fluid.spout', [1, 0.65, 0]);
    const tank = part('fluid.tank', [1.4, 0.45, 0], { fill: 0 });
    const { game, run, volume } = await play([main, spout, tank], [pipe(main, 'a', spout, 'a')], {
      running: [main, tank],
    });
    run(0.1);
    const [jet] = game.jets;
    expect(jet!.target).toBe(tank.id);
    const before = volume(tank);
    run(1);
    expect(volume(tank) - before).toBeCloseTo(jet!.flow, 3);
    run(60);
    expect(game.levelOf(tank)).toBeCloseTo(1, 6);
  });

  it('una bomba sube el agua, y una antirretorno evita que vuelva', async () => {
    const low = part('fluid.tank', [0, 0.45, 0], { fill: 100 });
    const pump = part('fluid.pump', [1, 0.11, 0]);
    const check = part('fluid.check', [1.6, 0.1, 0]);
    const high = part('fluid.tank', [2.5, 3, 0], { fill: 0 });
    const links = [
      pipe(low, 'abajo', pump, 'a'),
      pipe(pump, 'b', check, 'a'),
      pipe(check, 'b', high, 'abajo'),
    ];
    const outlet = part('electric.outlet', [1, 1, 2]);
    const breaker = part('electric.switch', [1, 1, 1.5]);
    const wires = [
      createConnection('wire', outlet.id, breaker.id, { terminals: ['+', 'a'] }),
      createConnection('wire', breaker.id, pump.id, { terminals: ['b', '+'] }),
      createConnection('wire', pump.id, outlet.id, { terminals: ['-', '-'] }),
    ];
    const entities = [low, pump, check, high, outlet, breaker];
    const { game, world, run, volume } = await play(entities, [...links, ...wires], {
      controls: { [breaker.id]: 1 },
    });
    run(10);
    const raised = volume(high);
    expect(raised).toBeGreaterThan(0.03);
    expect(game.fluidOf(pump.id)!.pressure).toBeGreaterThan(2e4);
    expect(game.takeFailures()).toEqual([]);
    game.sync({ ...world, controls: { [breaker.id]: 0 } });
    run(0.5);
    const stopped = volume(high);
    run(5);
    expect(volume(high)).toBeCloseTo(stopped, 5);
  });

  it('un depósito vacío no da agua aunque la bomba tire de él', async () => {
    const tank = part('fluid.tank', [0, 0.45, 0], { fill: 5 });
    const pump = part('fluid.pump', [1, 0.11, 0]);
    const other = part('fluid.tank', [2, 0.45, 0], { fill: 0 });
    const { run, volume } = await play(
      [tank, pump, other],
      [pipe(tank, 'abajo', pump, 'a'), pipe(pump, 'b', other, 'arriba')],
    );
    run(1 / 60);
    const total = volume(tank) + volume(other);
    run(30);
    expect(volume(tank)).toBeLessThan(1e-3);
    expect(volume(other)).toBeLessThan(total + 1e-3);
  });

  it('una válvula regula el caudal y cerrada lo corta', async () => {
    const main = part('fluid.main', [0, 0.06, 0]);
    const valve = part('fluid.valve', [0.8, 0.1, 0]);
    const spout = part('fluid.spout', [2, 0.65, 0]);
    const { game, world, run } = await play(
      [main, valve, spout],
      [pipe(main, 'a', valve, 'a'), pipe(valve, 'b', spout, 'a')],
    );
    const flowAt = (opening: number) => {
      game.sync({ ...world, controls: { [valve.id]: opening } });
      run(0.2);
      return game.fluidOf(spout.id)!.flow;
    };
    const full = flowAt(100);
    const little = flowAt(10);
    expect(little).toBeGreaterThan(0);
    expect(little).toBeLessThan(full * 0.6);
    expect(flowAt(0)).toBeLessThan(1e-6);
    expect(game.jets).toEqual([]);
  });

  it('una electroválvula se abre con corriente', async () => {
    const main = part('fluid.main', [0, 0.06, 0]);
    const valve = part('fluid.solenoid', [0.8, 0.1, 0]);
    const spout = part('fluid.spout', [2, 0.65, 0]);
    const battery = part('electric.battery', [0.8, 0.2, 1]);
    const links = [pipe(main, 'a', valve, 'a'), pipe(valve, 'b', spout, 'a')];
    const { game, world, run } = await play([main, valve, spout, battery], links);
    run(0.2);
    expect(game.jets).toEqual([]);
    const wire = cord(battery, '+', valve, 'a');
    game.sync({ ...world, connections: { ...world.connections, [wire.id]: wire } });
    run(0.2);
    expect(game.jets).toHaveLength(1);
  });

  it('el flotador de un depósito conduce cuando el agua llega a su altura', async () => {
    const main = part('fluid.main', [0, 0.06, 0]);
    const tank = part('fluid.tank', [1, 0.45, 0], { fill: 0, float: 50 });
    const battery = part('electric.battery', [1, 0.2, 2]);
    const bulb = part('electric.bulb', [2, 0.2, 2]);
    const wire = (a: EntityRecord, from: string, b: EntityRecord, to: string) =>
      createConnection('wire', a.id, b.id, { terminals: [from, to] });
    const { game, run } = await play(
      [main, tank, battery, bulb],
      [
        pipe(main, 'a', tank, 'arriba'),
        wire(battery, '+', tank, 'a'),
        wire(tank, 'b', bulb, 'a'),
        wire(bulb, 'b', battery, '-'),
      ],
    );
    run(1);
    expect(game.levelOf(tank)).toBeLessThan(0.5);
    expect(game.brightnessOf(bulb)).toBeLessThan(0.01);
    run(60);
    expect(game.levelOf(tank)).toBeGreaterThan(0.5);
    expect(game.brightnessOf(bulb)).toBeGreaterThan(0.5);
  });

  describe('cilindro hidráulico', () => {
    const cylinder = part('fluid.cylinder', [0, 0.315, 0]);
    const load = (materialId: 'wood' | 'steel', size = 0.6) => {
      const params = { width: size, height: size, depth: size };
      const hit = { target: cylinder, point: [0, 1, 0] as Vec3, normal: [0, 1, 0] as Vec3 };
      const placed = placePart(
        createEntity('primitive.box', { materialId, params }),
        hit,
        { yaw: 0, grid: null },
        [cylinder],
      );
      return { box: placed.entity, mount: placed.connection! };
    };
    const main = part('fluid.main', [1, 0.06, 0]);
    const valve = part('fluid.valve', [0.6, 0.1, 1]);
    const circuit = [pipe(main, 'a', valve, 'a'), pipe(valve, 'b', cylinder, 'a')];

    it('lo que se le pone encima queda montado en su vástago', () => {
      const { box, mount } = load('wood');
      expect(mount).toMatchObject({ kind: 'slider', b: cylinder.id });
      expect(box.transform.position[0]).toBeCloseTo(0, 6);
    });

    it('levanta la carga, y con la válvula cerrada la sostiene', async () => {
      const { box, mount } = load('wood');
      const start = box.transform.position[1];
      const { game, world, run } = await play([main, valve, cylinder, box], [...circuit, mount], {
        controls: { [valve.id]: 5 },
      });
      const height = () => game.poseOf(box.id)!.position[1] - start;
      for (let i = 0; i < 600 && height() < 0.2; i++) run(1 / 60);
      expect(height()).toBeGreaterThan(0.2);
      // La presión es la que sostiene el peso.
      const weight = getEntityMass(box) * 9.81;
      const { pressure } = game.fluidOf(cylinder.id)!;
      expect((pressure * Math.PI * 0.08 ** 2) / weight).toBeCloseTo(1, 1);
      game.sync({ ...world, controls: { [valve.id]: 0 } });
      run(0.2);
      const held = height();
      run(5);
      expect(height()).toBeCloseTo(held, 2);
      // Sostener una carga con el agua cortada no es estar atascado.
      expect(game.jams).toEqual([]);
      game.sync({ ...world, controls: { [valve.id]: 100 } });
      run(5);
      expect(height()).toBeCloseTo(0.5, 1);
      // Ni haber llegado al final.
      run(2);
      expect(game.jams).toEqual([]);
    });

    it('no puede con una carga demasiado pesada', async () => {
      const { box, mount } = load('steel');
      expect(getEntityMass(box)).toBeGreaterThan(1000);
      const { game, run } = await play([main, valve, cylinder, box], [...circuit, mount]);
      run(5);
      expect(game.poseOf(box.id)!.position[1]).toBeCloseTo(box.transform.position[1], 2);
      expect(game.jams).toHaveLength(1);
      const [jam] = game.jams;
      expect(jam).toMatchObject({ kind: 'overload', cylinder: cylinder.id, load: box.id });
      // Los 3 bar de la toma sobre un pistón de 8 cm de radio.
      expect(jam!.kind === 'overload' && jam!.force / 6000).toBeCloseTo(1, 1);
    });

    it('con la válvula cerrada no se le pide nada', async () => {
      const { box, mount } = load('steel');
      const { game, world, run } = await play([main, valve, cylinder, box], [...circuit, mount]);
      run(3);
      expect(game.jams).toHaveLength(1);
      game.sync({ ...world, controls: { [valve.id]: 0 } });
      run(0.5);
      expect(game.jams).toEqual([]);
    });

    it('señala lo que le cierra el paso, pero no lo que lleva encima suelto', async () => {
      const { box, mount } = load('wood');
      const top = box.transform.position[1] + 0.3;
      const beam = { ...part('primitive.box', [0.6, top + 0.65, 0]), anchored: true };
      const ball = part('primitive.sphere', [0, top + 0.11, 0], { radius: 0.1 });
      const loose = { ...ball, anchored: false };
      const { game, run } = await play(
        [main, valve, cylinder, box, beam, loose],
        [...circuit, mount],
        { running: [main, loose] },
      );
      run(6);
      expect(game.jams).toHaveLength(1);
      expect(game.jams[0]).toMatchObject({ kind: 'rub' });
      expect(new Set(jammedPieces(game.jams[0]!))).toEqual(new Set([box.id, beam.id]));
    });
  });
});
