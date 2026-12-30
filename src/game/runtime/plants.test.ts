import { afterEach, expect, it } from 'vitest';
import { IDENTITY, type Vec3 } from '@/core/math';
import { moveFragment } from '@/editor/fragment';
import { createWaterStorage } from '@/experiments/storage';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import type { SimulationRules } from '@/entities/simulation';
import type { EntityRecord, PartParams } from '@/entities/types';
import { createWorkshop } from '@/game/level/workshop';
import { createStarterWorld } from '@/game/level/starterWorld';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
let game: GameRuntime | null = null;
afterEach(() => {
  game?.dispose();
  game = null;
});

const put = (type: string, position: Vec3, params: PartParams = {}) =>
  createEntity(type, { anchored: true, params, transform: { position } });
const join = (kind: 'wire' | 'pipe', a: EntityRecord, from: string, b: EntityRecord, to: string) =>
  createConnection(kind, a.id, b.id, { terminals: [from, to] });

interface Options {
  controls?: Record<string, number>;
  rules?: Partial<SimulationRules>;
}

async function play(
  entities: EntityRecord[],
  links: ConnectionRecord[],
  {
    controls = {},
    rules = {},
  }: { controls?: Record<string, number>; rules?: Partial<SimulationRules> } = {},
) {
  game?.dispose();
  const ids = Object.fromEntries(entities.map((entity) => [entity.id, entity]));
  const world = {
    ...createStarterWorld(),
    entities: ids,
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: Object.keys(ids),
    controls,
    programs: {},
    simulation: { gravity: [0, -9.81, 0] as Vec3, ...rules },
  };
  const lab = (game = await GameRuntime.create(createWorkshop(), world));
  return {
    lab,
    change: (next: Required<Options>) =>
      lab.sync({
        ...world,
        controls: next.controls,
        simulation: { ...world.simulation, ...next.rules },
      }),
    run: (seconds: number) => {
      for (let i = 0; i < seconds * 60; i++) lab.advance(1 / 60, STILL);
    },
    watts: (id: string) => {
      const { voltage, current } = lab.readingOf(id as never)!;
      return -voltage * current;
    },
    gauge: (id: string, key: string) =>
      lab.gaugeOf(id as never)!.quantities.find((one) => one.key === key)!.value,
  };
}

/** Una central de agua con su toma, su caño y una bombilla. */
async function hydro(pressure: number, watts: number, opening = 100) {
  const plant = put('electric.hydro', [28, 0.45, 20]);
  const main = put('fluid.main', [26, 0.5, 20], { pressure });
  const spout = put('fluid.spout', [27, 0.5, 22]);
  const bulb = put('electric.bulb', [30, 0.3, 20], { power: watts });
  const links = [
    join('pipe', main, 'a', plant, 'a'),
    join('pipe', plant, 'b', spout, 'a'),
    join('wire', plant, '+', bulb, 'a'),
    join('wire', bulb, 'b', plant, '-'),
  ];
  const played = await play([plant, main, spout, bulb], links, {
    controls: { [plant.id]: opening },
  });
  played.run(3);
  return { ...played, plant, bulb };
}

it('el agua da un 80 % de presión por caudal, y más con más salto', async () => {
  const { lab, plant, bulb, watts } = await hydro(3, 200);
  const { flow, available } = lab.fluidOf(plant.id)!;
  expect(available!).toBeGreaterThan(300);
  expect(available!).toBeLessThan(0.8 * flow * 3e5);
  expect(watts(plant.id)).toBeGreaterThan(150);
  expect(watts(plant.id)).toBeLessThanOrEqual(available! + 1);
  expect(lab.brightnessOf(bulb)).toBeGreaterThan(0.8);
  const weak = await hydro(0.5, 200);
  expect(weak.lab.brightnessOf(weak.bulb)).toBeLessThan(0.4);
});

it('cerrada no pasa agua ni da corriente', async () => {
  const { lab, plant, watts } = await hydro(3, 200, 0);
  expect(lab.fluidOf(plant.id)!.flow).toBeLessThan(1e-6);
  expect(watts(plant.id)).toBeLessThan(0.01);
});

async function steam(watts: number, rules: Partial<SimulationRules> = {}) {
  const plant = put('electric.steam', [28, 0.7, 20]);
  const bulb = put('electric.bulb', [30, 0.3, 20], { power: watts });
  const links = [join('wire', plant, '+', bulb, 'a'), join('wire', bulb, 'b', plant, '-')];
  return { ...(await play([plant, bulb], links, { rules })), plant, bulb };
}

it('el vapor tarda en subir, y quema según lo que se le pide', async () => {
  const { lab, run, gauge, plant, bulb } = await steam(200);
  run(2);
  expect(lab.brightnessOf(bulb)).toBeLessThan(0.3);
  run(38);
  expect(lab.brightnessOf(bulb)).toBeGreaterThan(0.8);
  expect(gauge(plant.id, 'pressure')).toBeGreaterThan(8);
  expect(gauge(plant.id, 'pressure')).toBeLessThan(10);
  expect(gauge(plant.id, 'efficiency')).toBeGreaterThan(12);
  expect(gauge(plant.id, 'efficiency')).toBeLessThan(20);
  const little = gauge(plant.id, 'fuel')!;
  run(20);
  const spent = gauge(plant.id, 'fuel')! - little;
  const big = await steam(800);
  big.run(40);
  const before = big.gauge(big.plant.id, 'fuel')!;
  big.run(20);
  expect((big.gauge(big.plant.id, 'fuel')! - before) / spent).toBeGreaterThan(2.5);
});

it('sin aire no hay fuego', async () => {
  const { run, gauge, plant } = await steam(200, { air: 0 });
  run(5);
  expect(gauge(plant.id, 'fuel')).toBe(0);
});

it('lo que sobra de día sube agua, y de noche el agua da la luz', async () => {
  const at = { position: [28, 0, 19] as Vec3, rotation: IDENTITY };
  const { entities, connections, controls } = moveFragment(createWaterStorage(), at);
  const by = (name: string) => entities.find((entity) => entity.name === name)!;
  const [board, plant, high] = [by('Cuadro'), by('Central de agua'), by('Depósito de arriba')];
  const day = await play([...entities], [...connections], { controls, rules: { hour: 12 } });
  expect(day.lab.overlapOf(entities, connections)).toBeNull();
  day.run(25);
  expect(day.gauge(board.id, 'spent')).toBeGreaterThan(180);
  const raised = day.lab.levelOf(high);
  expect(raised).toBeGreaterThan(0.3);
  day.change({ rules: { hour: 23 }, controls: { [plant.id]: 100 } });
  day.run(8);
  // La bomba espera: no gasta el agua que baja en subirla otra vez.
  expect(day.lab.gaugeOf(board.id)!.balance!.waiting).toBe(true);
  expect(day.lab.gaugeOf(board.id)!.status).toBeUndefined();
  expect(day.gauge(board.id, 'made')).toBeGreaterThan(45);
  expect(day.gauge(board.id, 'spent')).toBeLessThan(65);
  expect(day.lab.levelOf(high)).toBeLessThan(raised);
});
