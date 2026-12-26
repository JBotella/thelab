import { afterEach, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { createEntity, getPart } from '@/entities/registry';
import { SUBSTANCES } from '@/entities/substances';
import type { EntityRecord, PartParams } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { rescaleEntity } from '@/editor/transform';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const substance = (name: string) => SUBSTANCES.findIndex((item) => item.name.startsWith(name));
const HAND = { position: [0, 1.4, 1] as Vec3, rotation: [0, 0, 0, 1] as const };

let game: GameRuntime | null = null;
afterEach(() => {
  game?.dispose();
  game = null;
});

const vessel = (type: string, position: Vec3, params: PartParams, size = 1) =>
  rescaleEntity(createEntity(type, { params, anchored: true, transform: { position } }), size);

async function play(entities: EntityRecord[], running = entities) {
  const made = await GameRuntime.create(createWorkshop(), {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: {},
    running: running.map(({ id }) => id),
    controls: {},
    programs: {},
  });
  game = made;
  made.moveHand(HAND, [1, 0, 0]);
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) made.advance(1 / 60, STILL);
  };
  return { made, run, litres: (entity: EntityRecord) => made.mixtureOf(entity)!.volume };
}

const ACID = { substance: substance('Ácido clorhídrico'), concentration: 0.5, fill: 40 };
const SODA = { substance: substance('Sosa'), concentration: 0.5, fill: 40 };

it.each(['beaker', 'erlenmeyer', 'florence', 'tube'])(
  'chemistry.%s se vierte entero en un vaso, sin perder nada, y reacciona',
  async (kind) => {
    const from = vessel(`chemistry.${kind}`, [0.6, 0.3, 0], ACID);
    const to = vessel('chemistry.beaker', [0, 0.3, 0], { ...SODA, fill: 20 });
    const { made, run, litres } = await play([from, to]);
    const [moved, before] = [litres(from), litres(from) + litres(to)];
    expect(made.hold(from.id)).toBe(true);
    run(1);
    // En la mano no se cae nada.
    expect(litres(from)).toBeCloseTo(moved, 6);
    made.pourInto(to.id);
    run(0.5);
    const start = made.mixtureOf(to)!.equilibrium.ph;
    run(8);
    const room = made.mixtureOf(to)!.capacity * 0.97;
    expect(litres(from) + litres(to)).toBeCloseTo(before, 5);
    if (before < room) expect(litres(from)).toBeLessThan(1e-6);
    else expect(litres(to)).toBeCloseTo(room, 2);
    expect(made.mixtureOf(to)!.equilibrium.ph).toBeLessThan(start + 1e-6);
    expect(made.mixtureOf(to)!.temperature).toBeGreaterThan(20);
    // Al dejarlo vuelve a donde estaba.
    made.putBack();
    expect(made.poseOf(from.id)!.position[0]).toBeCloseTo(0.6, 3);
  },
);

it('se para al soltar la tecla, y no rebosa', async () => {
  const from = vessel('chemistry.beaker', [0.6, 0.3, 0], { ...ACID, fill: 90 });
  const to = vessel('chemistry.tube', [0, 0.3, 0], { ...SODA, fill: 10 });
  const { made, run, litres } = await play([from, to]);
  const total = litres(from) + litres(to);
  made.hold(from.id);
  made.pourInto(to.id);
  while (litres(to) === made.mixtureOf(to)!.capacity * 0.1) run(1 / 60);
  made.pourInto(null);
  run(0.1);
  const after = litres(to);
  run(1);
  expect(litres(to)).toBe(after);
  made.pourInto(to.id);
  run(8);
  expect(made.mixtureOf(to)!.level).toBeCloseTo(0.97, 2);
  expect(litres(from) + litres(to)).toBeCloseTo(total, 5);
});

it('en la mesa de química, donde todo es pequeño, también acierta', async () => {
  const from = vessel('chemistry.beaker', [0.3, 0.05, 0], ACID, 0.2);
  const to = vessel('chemistry.erlenmeyer', [0, 0.05, 0], SODA, 0.2);
  const { made, run, litres } = await play([from, to]);
  const total = litres(from) + litres(to);
  made.hold(from.id);
  made.pourInto(to.id);
  run(8);
  expect(litres(from)).toBeLessThan(total * 0.2);
  expect(litres(from) + litres(to)).toBeCloseTo(total, 6);
});

it('no se coge lo que está parado, lo vacío ni una bureta', async () => {
  const [still, empty, burette] = [
    vessel('chemistry.beaker', [0, 0.3, 0], ACID),
    vessel('chemistry.beaker', [1, 0.3, 0], { ...ACID, fill: 0 }),
    vessel('chemistry.burette', [2, 0.6, 0], ACID),
  ];
  const { made } = await play([still, empty, burette], [empty, burette]);
  for (const { id } of [still, empty, burette]) expect(made.hold(id)).toBe(false);
});

it('si se para el recipiente que se lleva, se suelta', async () => {
  const from = vessel('chemistry.beaker', [0, 0.3, 0], ACID);
  const { made } = await play([from]);
  made.hold(from.id);
  made.sync({
    ...createStarterWorld(),
    entities: { [from.id]: from },
    connections: {},
    running: [],
    controls: {},
    programs: {},
  });
  made.advance(1 / 60, STILL);
  expect(made.holding).toBeNull();
});

it('una cucharada de bicarbonato en vinagre burbujea y enfría', async () => {
  const beaker = vessel('chemistry.beaker', [0, 0.3, 0], {
    substance: substance('Vinagre'),
    concentration: 0.5,
    fill: 40,
  });
  const { made, run } = await play([beaker]);
  const grams = made.spoon(beaker.id, substance('Bicarbonato'));
  expect(grams).toBeCloseTo(0.05 * made.mixtureOf(beaker)!.capacity * 84, 3);
  run(0.1);
  expect(made.mixtureOf(beaker)!.gas).toBeGreaterThan(0);
  run(3);
  expect(made.mixtureOf(beaker)!.temperature).toBeLessThan(20);
});

it('el cinc suelta hidrógeno en el ácido, y no en el agua', async () => {
  const [acid, water] = [
    vessel('chemistry.beaker', [0, 0.3, 0], ACID),
    vessel('chemistry.beaker', [1, 0.3, 0], { substance: 0, fill: 40 }),
  ];
  const { made, run } = await play([acid, water]);
  for (const { id } of [acid, water]) made.spoon(id, substance('Cinc'));
  run(1);
  expect(made.mixtureOf(acid)!.hydrogen).toBeGreaterThan(0);
  expect(made.mixtureOf(water)!.hydrogen).toBeLessThan(1e-6);
  expect(made.mixtureOf(water)!.metal).toBeGreaterThan(0);
});

it('en seco no se echa nada, y lo que no cabe disuelto no entra', async () => {
  const [dry, water] = [
    vessel('chemistry.beaker', [0, 0.3, 0], { substance: 0, fill: 0 }),
    vessel('chemistry.beaker', [1, 0.3, 0], { substance: 0, fill: 20 }),
  ];
  const { made } = await play([dry, water]);
  const soda = substance('Bicarbonato');
  expect(made.spoon(dry.id, soda)).toBe(0);
  let spoons = 0;
  while (made.spoon(water.id, soda) > 0) spoons++;
  // 1,1 mol/L como mucho.
  expect(spoons).toBeGreaterThan(2);
  const { contents, volume } = made.mixtureOf(water)!;
  expect(contents.sodium / volume).toBeCloseTo(1.1, 3);
  // La sal apenas enfría; el bicarbonato, algo más.
  expect(made.mixtureOf(water)!.temperature).toBeLessThan(20);
  expect(made.mixtureOf(water)!.temperature).toBeGreaterThan(14);
});

it('al construir se vuelca solo en otro, y vuelve a su sitio', async () => {
  const from = vessel('chemistry.beaker', [0.6, 0.3, 0], ACID);
  const to = vessel('chemistry.beaker', [0, 0.3, 0], { ...SODA, fill: 20 });
  const { made, run, litres } = await play([from, to]);
  const total = litres(from) + litres(to);
  expect(made.pourOver(from.id, to.id)).toBe(true);
  // El visor, mientras, sigue diciendo que nadie apunta a nada.
  made.pourInto(null);
  expect(made.holding).toBeNull();
  run(1);
  expect(made.poseOf(from.id)!.position[1]).toBeGreaterThan(0.4);
  run(9);
  expect(litres(from)).toBeLessThan(1e-6);
  expect(litres(to)).toBeCloseTo(total, 5);
  expect(made.poseOf(from.id)!.position[1]).toBeCloseTo(0.3, 3);
  // Vacío, ya no.
  expect(made.pourOver(from.id, to.id)).toBe(false);
});

it('un recipiente sin usar avisa cuando le cae algo dentro', async () => {
  const burette = vessel('chemistry.burette', [0, 0.6, 0], ACID);
  const { made } = await play([burette]);
  const world = made as unknown as { world: Parameters<GameRuntime['sync']>[0] };
  // Bajo la punta, que no está en el centro de la bureta.
  const outlet = getPart(burette.type).chemical!(burette.params);
  const [x, , z] = outlet.kind === 'vessel' ? outlet.outlet!.position : [0, 0, 0];
  const glass = vessel('chemistry.beaker', [x, 0.375, z], { ...SODA, fill: 10 }, 0.4);
  made.sync({
    ...world.world,
    entities: { [burette.id]: burette, [glass.id]: glass },
    controls: { [burette.id]: 100 },
  });
  expect(made.takeStirred()).toEqual([]);
  for (let i = 0; i < 30; i++) made.advance(1 / 60, STILL);
  expect(made.takeStirred()).toEqual([glass.id]);
});
