import { afterEach, describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import type { MaterialId } from '@/materials/catalog';
import { torchOf } from '@/systems/thermal/furnace';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const torchWith = (params: Record<string, number>) =>
  torchOf(createEntity('chemistry.torch', { params }))!;
const [PROPANE, ACETYLENE] = [torchWith({ gas: 0 }), torchWith({ gas: 1 })];

let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(entities: EntityRecord[], links: ConnectionRecord[] = []) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: entities.map(({ id }) => id),
    controls: {},
    programs: {},
  };
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  const run = (seconds: number, each?: (seconds: number) => void) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      each?.(i / 60);
      game.advance(1 / 60, STILL);
    }
  };
  /** Con el soplete en la mano, desde el lado −X. */
  const aim = (model: typeof PROPANE, [x, y, z]: Vec3) =>
    game.aimTorch(model, [x - 0.4, y, z], [1, 0, 0], true);
  return { game, world, run, aim };
}

const sheet = (
  materialId: MaterialId,
  at: Vec3,
  anchored = true,
  size: Vec3 = [0.005, 0.2, 0.08],
) =>
  createEntity('primitive.box', {
    params: { width: size[0], height: size[1], depth: size[2] },
    materialId,
    anchored,
    transform: { position: at },
  });

describe('cortar con el soplete', () => {
  /** Recorre la chapa de lado a lado, a media altura. */
  const across = async (materialId: MaterialId, model: typeof PROPANE, mmPerSecond = 4) => {
    const plate = sheet(materialId, [0, 1, 0]);
    const all = await play([plate]);
    const { run, aim } = all;
    aim(model, [0, 0.97, -0.039]);
    run(12);
    const seconds = 80 / mmPerSecond;
    run(seconds + 2, (t) => aim(model, [0, 0.97, -0.04 + Math.min(0.08, (t / seconds) * 0.08)]));
    return { ...all, plate };
  };

  it('el acetileno parte una chapa de acero, y el trozo de abajo cae', async () => {
    const { game, run, plate } = await across('steel', ACETYLENE);
    expect(game.cutOf(plate.id)).not.toBeNull();
    expect(game.offcuts).toHaveLength(1);
    game.aimTorch(null);
    run(2);
    // La pieza sigue fija, y lo suelto está en el suelo.
    expect(game.poseOf(plate.id)!.position[1]).toBeCloseTo(1, 3);
    expect(game.offcutPose(game.offcuts[0]!).position[1]).toBeLessThan(0.3);
    game.restoreLost();
    expect(game.offcuts).toHaveLength(0);
    expect(game.cutOf(plate.id)).toBeNull();
  }, 60_000);

  it('el propano no puede con el acero, y sí con el estaño', async () => {
    const steel = await across('steel', PROPANE);
    expect(steel.game.cutOf(steel.plate.id)).toBeNull();
    runtime?.dispose();
    const tin = await across('tin', PROPANE, 8);
    expect(tin.game.cutOf(tin.plate.id) !== null || tin.game.meltOf(tin.plate)).toBeTruthy();
  }, 60_000);

  it('se queda sujeto el trozo que está unido a algo', async () => {
    const wall = createEntity('primitive.box', {
      params: { width: 0.05, height: 0.05, depth: 0.05 },
      materialId: 'concrete',
      anchored: true,
      transform: { position: [0, 0.875, 0] },
    });
    const plate = sheet('steel', [0, 1, 0], false);
    const weld = createConnection('weld', plate.id, wall.id, { anchorA: [0, -0.1, 0] });
    const { game, run, aim } = await play([wall, plate], [weld]);
    aim(ACETYLENE, [0, 0.95, -0.039]);
    run(12);
    run(22, (t) => aim(ACETYLENE, [0, 0.95, -0.04 + Math.min(0.08, t * 0.004)]));
    expect(game.offcuts).toHaveLength(1);
    // Aunque el de arriba es más grande, el que se queda es el de abajo.
    const heights = game.cutOf(plate.id)!.shapes.map(({ position }) => position[1]);
    expect(Math.max(...heights)).toBeLessThan(-0.03);
  }, 60_000);
});

describe('soldar con el soplete', () => {
  it('dos barras que se tocan quedan unidas, y sin fundir la junta no', async () => {
    const join = async (melts: boolean) => {
      const size: Vec3 = [0.01, 0.1, 0.04];
      const top = sheet('steel', [0, 1.05, 0], true, size);
      const bottom = sheet('steel', [0, 0.949, 0], false, size);
      const shelf = createEntity('primitive.box', {
        params: { width: 0.1, height: 0.02, depth: 0.1 },
        materialId: 'concrete',
        anchored: true,
        transform: { position: [0, 0.888, 0] },
      });
      const { game, run, aim } = await play([top, bottom, shelf]);
      if (melts) aim(ACETYLENE, [-0.005, 1.004, 0]);
      run(60);
      return { game, top, bottom };
    };
    const { game, top, bottom } = await join(true);
    expect(game.beads.length).toBeGreaterThan(0);
    expect(game.areTorchWelded(top.id, bottom.id)).toBe(true);
    runtime?.dispose();
    const cold = await join(false);
    expect(cold.game.areTorchWelded(cold.top.id, cold.bottom.id)).toBe(false);
  }, 60_000);
});
