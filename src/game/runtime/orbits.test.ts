import { afterEach, expect, it } from 'vitest';
import { distance, type Vec3 } from '@/core/math';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, PartParams } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { planMechanisms } from '@/systems/mechanics/mechanisms';
import { AU } from '@/systems/astronomy/Orbits';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const SPOT: Vec3 = [0, 0.375, 3];
const TOP = 0.75;

let game: GameRuntime;
afterEach(() => game.dispose());

/** Astro a `au` unidades astronómicas del centro de la mesa. */
const put = (type: string, au: number, params: PartParams = {}): EntityRecord => {
  const astro = createEntity(`astronomy.${type}`, { params });
  const x = SPOT[0] + ((au * AU) / 300e9) * 1.2;
  return {
    ...astro,
    transform: { ...astro.transform, position: [x, TOP + astro.params.radius!, SPOT[2]] },
  };
};

async function setup(
  astros: EntityRecord[],
  running: EntityRecord[],
  params: PartParams = {},
  position = SPOT,
) {
  const table = createEntity('astronomy.table', { transform: { position }, params });
  const world = {
    ...createStarterWorld(),
    entities: Object.fromEntries([table, ...astros].map((piece) => [piece.id, piece])),
    connections: {},
    running: running.map(({ id }) => id),
    controls: {},
    programs: {},
  };
  game = await GameRuntime.create(createWorkshop(), world);
  return { table, world };
}
const advance = (seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) game.advance(1 / 60, STILL);
};

it('la mesa y sus astros se encienden juntos, y el año sale de 365 días', async () => {
  const [star, earth] = [put('star', 0), put('planet', 1)];
  const { table, world } = await setup([star, earth], [earth]);
  expect(planMechanisms(world).filter(({ live }) => live)[0]!.entities).toHaveLength(3);
  const { orbit, around } = game.astroOf(earth.id)!;
  expect(around).toBe(star.id);
  expect(orbit!.period! / 86_400).toBeCloseTo(365.26, 0);
  expect(orbit!.speed / 1000).toBeCloseTo(29.8, 0);
  // A 20 días por segundo, media vuelta en 9,13 s: está al otro lado.
  advance(9.13);
  expect(game.tableOf(table.id)!.days).toBeCloseTo(182.6, 0);
  const [x, y, z] = game.poseOf(earth.id)!.position;
  expect(x).toBeCloseTo(-0.598, 1);
  expect(z).toBeCloseTo(SPOT[2], 1);
  // Flota sobre la mesa.
  expect(y).toBeCloseTo(TOP + 1.2 * 0.28, 2);
});

it('con el tiempo a 0 se detiene, y al apagarla todo vuelve a su sitio', async () => {
  const [star, earth] = [put('star', 0), put('planet', 1)];
  const { table, world } = await setup([star, earth], [earth]);
  advance(3);
  game.sync({ ...world, controls: { [table.id]: 0 } });
  advance(0.1);
  const still = game.poseOf(earth.id)!.position;
  advance(1);
  expect(distance(game.poseOf(earth.id)!.position, still)).toBeLessThan(1e-9);
  game.sync({ ...world, running: [] });
  advance(0.1);
  expect(game.poseOf(earth.id)!.position).toEqual(earth.transform.position);
});

it('sin velocidad se estrella en la estrella, y con demasiada se va de la mesa', async () => {
  const [star, falls, leaves] = [
    put('star', 0),
    put('planet', 0.8, { speed: 0 }),
    put('planet', 1.6, { speed: 180 }),
  ];
  await setup([star, falls, leaves], [star]);
  expect(game.astroOf(leaves.id)!.orbit!.period).toBeNull();
  advance(12);
  expect(game.astroOf(falls.id)).toMatchObject({ state: 'absorbed', around: star.id });
  expect(game.isGone(falls.id)).toBe(true);
  expect(game.isGone(leaves.id)).toBe(true);
  expect(game.isGone(star.id)).toBe(false);
});

it('empujándola a pie, la mesa no se mueve de su sitio', async () => {
  // Delante de donde se aparece, y en marcha, atornillada.
  const { table, world } = await setup([], [], {}, [4, 0.375, 4]);
  game.sync({ ...world, running: [table.id] });
  advance(0.5);
  const start = game.poseOf(table.id)!.position;
  for (let i = 0; i < 180; i++) game.advance(1 / 60, { ...STILL, forward: 1, sprint: true });
  expect(distance(game.poseOf(table.id)!.position, start)).toBeLessThan(1e-6);
});

it('se puede mirar un astro en marcha, y suelto solo cae', async () => {
  const [star, earth] = [put('star', 0), put('planet', 1)];
  const loose = createEntity('astronomy.planet', { transform: { position: [5, 2, 3] } });
  await setup([star, earth, loose], [earth, loose]);
  advance(2);
  const { position } = game.poseOf(earth.id)!;
  const from: Vec3 = [position[0], position[1] + 1, position[2]];
  expect(game.pick(from, [0, -1, 0])!.target!.id).toBe(earth.id);
  expect(game.astroOf(loose.id)).toBeNull();
  expect(game.poseOf(loose.id)!.position[1]).toBeLessThan(0.1);
});
