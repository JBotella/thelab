import { afterEach, describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import { INDICATORS, SUBSTANCES } from '@/entities/substances';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';
import { createSampleChemistry } from '@/game/level/sampleChemistry';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { colorOf } from '@/systems/chemistry/color';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const substance = (name: string) => SUBSTANCES.findIndex((item) => item.name.startsWith(name));
const UNIVERSAL = INDICATORS.indexOf('Universal');

const part = (type: string, position: Vec3, params: PartParams = {}) =>
  createEntity(type, { params, anchored: true, transform: { position } });
const wire = (a: EntityRecord, from: string, b: EntityRecord, to: string): ConnectionRecord =>
  createConnection('wire', a.id, b.id, { terminals: [from, to] });

let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(
  entities: EntityRecord[],
  links: ConnectionRecord[] = [],
  controls: Record<string, number> = {},
) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: entities.map(({ id }) => id),
    controls,
    programs: {},
  };
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, STILL);
  };
  return { game, world, run, mixture: (entity: EntityRecord) => game.mixtureOf(entity)! };
}

describe('química', () => {
  const acid = { substance: substance('Ácido clorhídrico'), concentration: 0.5, fill: 30 };
  const soda = { substance: substance('Sosa'), concentration: 1, fill: 100 };

  it('la bureta cerrada no gotea; abierta, neutraliza el ácido y cambia el color', async () => {
    const beaker = part('chemistry.beaker', [0, 0.21, 0], { ...acid, indicator: UNIVERSAL });
    const burette = part('chemistry.burette', [0, 0.5, 0], soda);
    const { game, world, run, mixture } = await play([beaker, burette]);
    run(1);
    expect(game.jets).toEqual([]);
    expect(mixture(beaker).equilibrium.ph).toBeLessThan(0.5);
    const [red, , blue] = colorOf(mixture(beaker));
    expect(red).toBeGreaterThan(blue);

    const total = mixture(beaker).volume + mixture(burette).volume;
    game.sync({ ...world, controls: { [burette.id]: 100 } });
    run(5);
    expect(game.jets[0]).toMatchObject({ target: beaker.id });
    expect(mixture(beaker).volume + mixture(burette).volume).toBeCloseTo(total, 6);
    expect(mixture(beaker).temperature).toBeGreaterThan(20.5);
    run(30);
    expect(mixture(burette).volume).toBeCloseTo(0, 6);
    expect(mixture(beaker).equilibrium.ph).toBeGreaterThan(12);
    const [redAfter, , blueAfter] = colorOf(mixture(beaker));
    expect(blueAfter).toBeGreaterThan(redAfter);
  });

  it('el agua de un caño diluye lo que hay en un vaso', async () => {
    const main = part('fluid.main', [2, 0.06, 0], { pressure: 0.2 });
    const spout = part('fluid.spout', [-0.4, 0.65, 0], { radius: 0.01 });
    const beaker = part('chemistry.beaker', [0, 0.21, 0], { ...acid, fill: 5 });
    const pipe = createConnection('pipe', main.id, spout.id, { terminals: ['a', 'a'] });
    const { run, mixture } = await play([main, spout, beaker], [pipe]);
    const before = mixture(beaker).equilibrium.ph;
    run(20);
    expect(mixture(beaker).volume).toBeGreaterThan(5);
    expect(mixture(beaker).equilibrium.ph).toBeGreaterThan(before + 0.5);
  });

  it.each(['chemistry.erlenmeyer', 'chemistry.florence'])(
    'en %s solo entra lo que acierta en la boca',
    async (type) => {
      const tall = 0.42;
      const [inside, outside] = [0, 2].map((x) =>
        part(type, [x, tall / 2, 0], { ...acid, height: tall }),
      ) as [EntityRecord, EntityRecord];
      const open = { ...soda, reach: 0.4 };
      const above = part('chemistry.burette', [0, 1, 0], open);
      const aside = part('chemistry.burette', [2.1, 1, 0], open);
      const all = [inside, outside, above, aside];
      const { game, run, mixture } = await play(all, [], { [above.id]: 100, [aside.id]: 100 });
      const before = mixture(outside).volume;
      run(5);
      expect(game.jets.map(({ target }) => target)).toEqual([inside.id, null]);
      expect(mixture(inside).volume).toBeGreaterThan(before);
      expect(mixture(outside).volume).toBeCloseTo(before, 9);
    },
  );

  it('una placa enchufada hierve el agua, y apartada no la calienta', async () => {
    const size = { radius: 0.03, height: 0.08, fill: 50 };
    const outlet = part('electric.outlet', [1, 1, 2]);
    const heater = part('chemistry.heater', [0, 0.05, 0], { power: 1000 });
    const beaker = part('chemistry.beaker', [0, 0.14, 0], size);
    const away = part('chemistry.beaker', [1, 0.04, 0], size);
    const links = [wire(outlet, '+', heater, '+'), wire(heater, '-', outlet, '-')];
    const { game, run, mixture } = await play([outlet, heater, beaker, away], links);
    const litres = mixture(beaker).volume;
    run(10);
    // 10 kJ, menos lo poco que se va al aire.
    const expected = 10 / (litres * 4.18);
    expect(mixture(beaker).temperature - 20).toBeGreaterThan(Math.min(expected, 80) * 0.9);
    run(60);
    expect(mixture(beaker).temperature).toBeCloseTo(100, 3);
    expect(mixture(beaker).volume).toBeLessThan(litres * 0.95);
    expect(mixture(away).temperature).toBeCloseTo(20, 6);
    expect(game.takeFailures()).toEqual([]);
  });

  it('valora sola: la sonda corta la bureta al llegar a pH 7', async () => {
    const battery = part('electric.battery', [2, 0.2, 2]);
    const relay = part('electronic.relay', [2, 0.2, 3]);
    const beaker = part('chemistry.beaker', [0, 0.21, 0], acid);
    const burette = part('chemistry.burette', [0, 0.5, 0], { ...soda, time: 60 });
    const probe = part('chemistry.ph-probe', [0.07, 0.3, 0], { ph: 7 });
    const links = [
      wire(battery, '+', probe, 'a'),
      wire(probe, 'b', relay, 'ca'),
      wire(relay, 'cb', battery, '-'),
      wire(battery, '+', relay, 'com'),
      wire(relay, 'nc', burette, '+'),
      wire(burette, '-', battery, '-'),
    ];
    const { game, run, mixture } = await play([battery, relay, beaker, burette, probe], links, {
      [burette.id]: 100,
    });
    run(2);
    expect(game.jets).toHaveLength(1);
    run(60);
    expect(game.jets).toEqual([]);
    expect(mixture(burette).level).toBeGreaterThan(0.05);
    expect(mixture(beaker).equilibrium.ph).toBeGreaterThanOrEqual(7);
    const left = mixture(burette).volume;
    run(5);
    expect(mixture(burette).volume).toBe(left);
  });

  it('la muestra de la mesa vira de ácido a básico', async () => {
    const { entities, connections } = createSampleChemistry();
    const [burette, beaker] = entities as [EntityRecord, EntityRecord];
    expect(connections).toHaveLength(1);
    const { run, mixture } = await play(entities, connections, { [burette.id]: 100 });
    expect(mixture(beaker).equilibrium.ph).toBeLessThan(1);
    run(40);
    expect(mixture(beaker).equilibrium.ph).toBeGreaterThan(12);
    expect(mixture(beaker).level).toBeLessThan(1);
  });

  it('parado se ve lo de empezar, y al volver a empezar se recupera', async () => {
    const beaker = part('chemistry.beaker', [0, 0.21, 0], acid);
    const burette = part('chemistry.burette', [0, 0.5, 0], soda);
    const { game, world, run, mixture } = await play([beaker, burette], [], { [burette.id]: 100 });
    run(5);
    const mixed = mixture(beaker).equilibrium.ph;
    game.sync({ ...world, running: [] });
    expect(mixture(beaker).equilibrium.ph).toBeLessThan(mixed);
    expect(mixture(beaker).level).toBeCloseTo(0.3, 6);
  });
});
