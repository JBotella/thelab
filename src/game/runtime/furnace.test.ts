import { afterEach, describe, expect, it } from 'vitest';
import { IDENTITY_TRANSFORM, type Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import type { MaterialId } from '@/materials/catalog';
import { PLACES } from '@/entities/simulation';
import { torchOf } from '@/systems/thermal/furnace';
import { GameRuntime, HAND_TORCH } from './GameRuntime';
import { Heat } from './Heat';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(
  entities: EntityRecord[],
  links: ConnectionRecord[] = [],
  extra: Partial<WorldDocument> = {},
) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: entities.map(({ id }) => id),
    controls: {},
    programs: {},
    ...extra,
  };
  runtime?.dispose();
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  const run = (seconds: number, until = () => false) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      game.advance(1 / 60, STILL);
      if (until()) return i / 60;
    }
    return Infinity;
  };
  return { game, world, run };
}
const put = (type: string, position: Vec3, params: PartParams = {}) =>
  createEntity(type, { params, anchored: true, transform: { position } });
const cube = (position: Vec3, side: number, materialId: MaterialId = 'steel', anchored = false) =>
  createEntity('primitive.box', {
    params: { width: side, height: side, depth: side },
    materialId,
    anchored,
    transform: { position },
  });
const oven = (params: PartParams = {}) => {
  const outlet = put('electric.outlet', [3, 1, 2]);
  const furnace = put('chemistry.furnace', [0, 0.21, 0], params);
  const cord = createConnection('cord', outlet.id, furnace.id, { terminals: ['+', '+'] });
  return { outlet, furnace, cord };
};
const HAND = { ...IDENTITY_TRANSFORM, position: [0, 1.3, 1] as Vec3 };
const torch = (params: PartParams = {}) => put('chemistry.torch', [0, 0.2, 0], params);
/** m de la boquilla de un soplete a su centro. */
const NOZZLE = 0.15;

describe('horno', () => {
  it('cerrado llega a 1000 °C y se mantiene; abierto cae a unos 600 sin dejar de gastar', async () => {
    const { outlet, furnace, cord } = oven();
    const { game, world, run } = await play([outlet, furnace], [cord]);
    const celsius = () => game.furnaceOf(furnace)!.celsius;
    const wait = run(300, () => celsius() > 990);
    expect(wait).toBeGreaterThan(60);
    expect(wait).toBeLessThan(300);
    run(20);
    expect(Math.abs(celsius() - 1000)).toBeLessThan(10);
    game.sync({ ...world, controls: { [furnace.id]: 1 } });
    run(90);
    const settled = celsius();
    expect(settled).toBeLessThan(650);
    expect(settled).toBeGreaterThan(550);
    run(10);
    expect(Math.abs(celsius() - settled)).toBeLessThan(10);
    expect(game.readingOf(furnace.id)!.current).toBeGreaterThan(10);
  });

  it('pone al rojo lo que se mete con las pinzas, y no lo que tiene al lado', async () => {
    const { outlet, furnace, cord } = oven();
    const [inside, beside] = [cube([1, 0.015, 0], 0.03), cube([0.24, 0.02, 0], 0.03)];
    const { game, world, run } = await play([outlet, furnace, inside, beside], [cord], {});
    game.sync({ ...world, controls: { [furnace.id]: 1 } });
    game.carry(inside.id, HAND);
    expect(game.release([0, 0.2, 0.1], furnace)).toBe(true);
    game.sync({ ...world, controls: { [furnace.id]: 0 } });
    run(300, () => game.glowOf(inside.id) > 800);
    expect(game.furnaceAt(game.poseOf(inside.id)!.position)?.id).toBe(furnace.id);
    expect(game.shutFurnaceAt(game.poseOf(inside.id)!.position)?.id).toBe(furnace.id);
    expect(game.glowOf(inside.id)).toBeGreaterThan(800);
    expect(game.glowOf(beside.id)).toBeLessThan(30);
  });

  it('no admite lo que no cabe, y la madera de dentro arde', async () => {
    const { outlet, furnace, cord } = oven({ target: 600 });
    const [big, wood] = [cube([1, 0.15, 0], 0.3), cube([0, 0.13, 0], 0.05, 'wood')];
    const { game, run } = await play([outlet, furnace, big, wood], [cord]);
    game.carry(big.id, HAND);
    expect(game.release([0, 0.2, 0.1], furnace)).toBe(false);
    expect(run(200, () => game.burnOf(wood.id)?.burning === true)).toBeLessThan(200);
  });
});

describe('soplete', () => {
  it('pone al rojo un cubo de 3 cm mientras uno de 10 apenas se calienta', async () => {
    const heat = async (side: number) => {
      const target = cube([NOZZLE + 0.06 + side / 2, 0.2, 0], side, 'steel', true);
      const { game, run } = await play([torch(), target]);
      run(120);
      return game.glowOf(target.id);
    };
    const [small, large] = [await heat(0.03), await heat(0.1)];
    expect(small).toBeGreaterThan(600);
    expect(large).toBeLessThan(120);
    expect(large).toBeGreaterThan(30);
  });

  it('donde da la llama sube mucho antes que el resto, y más con acetileno o en una chapa', async () => {
    const heat = async (depth: number, gas: number, seconds = 15) => {
      const target = createEntity('primitive.box', {
        params: { width: depth, height: 0.1, depth: 0.1 },
        materialId: 'steel',
        anchored: true,
        transform: { position: [NOZZLE + 0.06 + depth / 2, 0.2, 0] },
      });
      const { game, run } = await play([torch({ gas }), target]);
      run(seconds);
      const spot = () => [...game.hotSpots].find(({ id }) => id === target.id);
      const hot = spot()!;
      expect(hot.at[0]).toBeCloseTo(depth / -2, 2);
      expect(hot.radius).toBeLessThan(0.02);
      return { ...hot, celsius: hot.core + hot.rise, game, run, spot };
    };
    const propane = await heat(0.1, 0);
    expect(propane.core).toBeLessThan(40);
    expect(propane.celsius).toBeGreaterThan(250);
    const acetylene = await heat(0.1, 1);
    expect(acetylene.celsius).toBeGreaterThan(propane.celsius + 200);
    const sheet = await heat(0.002, 0, 8);
    expect(sheet.celsius).toBeGreaterThan(600);
  }, 20_000);

  it('al apagarlo, la mancha se iguala con el resto', () => {
    const heat = new Heat();
    const block = cube([0, 0, 0], 0.1, 'steel');
    const lick = { at: [0, 0, 0.05] as Vec3, radius: 0.018, celsius: 1950, gives: 0.7 };
    for (let i = 0; i < 200; i++) {
      heat.lick(block, lick, 20, 0.1);
      heat.ebb(20, 0.1);
    }
    const hot = heat.at(block.id, lick.at, 0.001, 20);
    expect(hot).toBeGreaterThan(250);
    expect(heat.at(block.id, [0, 0, -0.05], 0.001, 20)).toBeLessThan(hot / 3);
    for (let i = 0; i < 1200; i++) heat.ebb(20, 0.1);
    expect([...heat.hotSpots]).toEqual([]);
  });

  it('el agua apaga la mancha enseguida', () => {
    const heat = new Heat();
    const wood = cube([0, 0, 0], 0.08, 'wood');
    const lick = { at: [0, 0, 0.04] as Vec3, radius: 0.018, celsius: 1950, gives: 0.7 };
    for (let i = 0; i < 200; i++) heat.lick(wood, lick, 20, 0.1);
    expect(heat.at(wood.id, lick.at, 0.001, 20)).toBeGreaterThan(500);
    for (let i = 0; i < 20; i++) heat.quench(wood.id, 60, 0.1);
    expect(heat.at(wood.id, lick.at, 0.001, 20)).toBeLessThan(200);
  });

  it('solo llega hasta donde llega su llama, y apagado no calienta', async () => {
    const far = cube([1, 0.2, 0], 0.05, 'steel', true);
    const near = cube([NOZZLE + 0.08, 0.2, 0], 0.05, 'steel', true);
    const { game, run } = await play([torch(), far]);
    run(10);
    expect(game.glowOf(far.id)).toBeLessThan(21);
    const flame = torch();
    const off = await play([flame, near], [], { controls: { [flame.id]: 0 } });
    off.run(10);
    expect(off.game.flameOf(flame.id)).toBeNull();
    expect(off.game.glowOf(near.id)).toBeLessThan(21);
  });

  it('prende la madera, y calienta lo que se le acerca con las pinzas', async () => {
    const wood = cube([NOZZLE + 0.08, 0.2, 0], 0.05, 'wood', true);
    const burning = await play([torch(), wood]);
    burning.run(6);
    expect(burning.game.burnOf(wood.id)!.burning).toBe(true);
    const metal = cube([1, 0.015, 0], 0.03);
    const { game, run } = await play([torch(), metal]);
    game.carry(metal.id, { ...IDENTITY_TRANSFORM, position: [NOZZLE + 0.08, 0.2, 0] });
    run(20);
    expect(game.glowOf(metal.id)).toBeGreaterThan(100);
  });

  it('en la mano calienta lo que se mira, solo mientras da llama y a su alcance', async () => {
    const model = torchOf(torch())!;
    const eye: Vec3 = [0, 1.6, 0];
    const ahead: Vec3 = [1, 0, 0];
    const hot = async (away: number, lit: boolean) => {
      const metal = cube([away + 0.025, 1.6, 0], 0.05, 'steel', true);
      const { game, run } = await play([metal]);
      game.aimTorch(model, eye, ahead, lit);
      run(8);
      const { from } = game.handTorch!;
      const burns = game.flameOf(HAND_TORCH) !== null;
      game.aimTorch(null);
      run(0.1);
      expect(game.handTorch).toBeNull();
      expect(game.flameOf(HAND_TORCH)).toBeNull();
      return { celsius: game.glowOf(metal.id), nozzle: from[0], aside: from[2], burns };
    };
    // Uno montado, con la boquilla igual de cerca.
    const gap = model.reach * 0.45;
    const same = cube([NOZZLE + gap + 0.025, 0.2, 0], 0.05, 'steel', true);
    const fixed = await play([torch(), same]);
    fixed.run(8);
    const usual = fixed.game.glowOf(same.id);
    expect(usual).toBeGreaterThan(35);
    const near = await hot(1, true);
    expect(near.burns).toBe(true);
    expect(Math.abs(near.celsius - usual)).toBeLessThan(2);
    // La boquilla se queda delante de la pieza, también si está pegada a la cara.
    expect(near.nozzle).toBeLessThan(1);
    expect(near.nozzle).toBeGreaterThan(0.8);
    expect(Math.abs(near.aside)).toBeGreaterThan(0.02);
    const close = await hot(0.3, true);
    expect(close.nozzle).toBeLessThan(0.3);
    expect(Math.abs(close.celsius - usual)).toBeLessThan(2);
    expect((await hot(1, false)).celsius).toBeLessThan(21);
    expect((await hot(4, true)).celsius).toBeLessThan(21);
  });

  it('en la Luna el propano no arde, y el acetileno con oxígeno sí', async () => {
    const [propane, acetylene] = [torch(), torch({ gas: 1 })];
    const moon = { simulation: { ...createStarterWorld().simulation, ...PLACES[1]!.rules } };
    const first = await play([propane], [], moon);
    first.run(1);
    expect(first.game.flameOf(propane.id)).toBeNull();
    const second = await play([acetylene], [], moon);
    second.run(1);
    expect(second.game.flameOf(acetylene.id)).not.toBeNull();
  });
});
