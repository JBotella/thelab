import { afterEach, describe, expect, it } from 'vitest';
import { IDENTITY_TRANSFORM, type Vec3 } from '@/core/math';
import { volumeOf } from '@/core/geometry';
import { sketchParams } from '@/entities/sketch';
import { getEntityMass, solidVolumeOf } from '@/entities/mass';
import { createEntity, getPart, mountOf } from '@/entities/registry';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import type { MaterialId } from '@/materials/catalog';
import { thermalOf } from '@/materials/thermal';
import { GameRuntime } from './GameRuntime';
import type { Heat } from './Heat';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(entities: EntityRecord[]) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: {},
    running: entities.map(({ id }) => id),
    controls: {},
    programs: {},
  };
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  const run = (seconds: number, until = () => false) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      game.advance(1 / 60, STILL);
      if (until()) return i / 60;
    }
    return Infinity;
  };
  const { heat } = game as unknown as { heat: Heat };
  /** Lo funde de golpe, y lo deja \`over\` grados por encima. */
  const melt = (entity: EntityRecord, over: number) => {
    const { limit, heat: own, fusion } = thermalOf(entity.materialId);
    heat.give(entity, getEntityMass(entity) * (own * (limit - 20 + over) + fusion!.latent), 20);
  };
  return { game, world, run, melt, heat };
}
const put = (type: string, position: Vec3, params: PartParams = {}, anchored = false) =>
  createEntity(type, { params, anchored, transform: { position } });
const cube = (position: Vec3, side: number, materialId: MaterialId) =>
  createEntity('primitive.box', {
    params: { width: side, height: side, depth: side },
    materialId,
    transform: { position },
  });
const HAND = { ...IDENTITY_TRANSFORM, position: [0.5, 1.2, 0.5] as Vec3 };
const crucible = () => put('chemistry.crucible', [0, 0.051, 0]);
const createPiece = ({ type, params }: EntityRecord) => {
  const model = getPart(type).chemical!(params);
  if (model.kind !== 'mould') throw new Error('No es un molde');
  return model.piece.params;
};
const kg = (parts: object) => Object.values(parts).reduce((sum: number, n: number) => sum + n, 0);

describe('aleaciones', () => {
  it('cobre y estaño líquidos en un crisol dan bronce, con la masa de los dos', async () => {
    const copper = cube([0, 0.045, 0], 0.04, 'copper');
    const tin = cube([0, 0.08, 0], 0.025, 'tin');
    const { game, run, melt } = await play([crucible(), copper, tin]);
    melt(tin, 900);
    run(0.3);
    // Con el cobre aún sólido no se mezclan.
    expect(game.castings.size).toBe(1);
    melt(copper, 300);
    run(0.5);
    const [alloy] = [...game.castings.values()];
    expect(game.castings.size).toBe(1);
    expect(alloy!.entity.materialId).toBe('bronze');
    expect(kg(alloy!.parts)).toBeCloseTo(getEntityMass(copper) + getEntityMass(tin), 6);
    expect(getEntityMass(alloy!.entity)).toBeCloseTo(kg(alloy!.parts), 6);
    expect([...alloy!.sources].sort()).toEqual([copper.id, tin.id].sort());
    expect(game.isGone(tin.id)).toBe(true);
    expect(game.lost).toEqual([]);
    // Lo que propone la ficha del molde: con eso se llena uno de lingote.
    const mould = put('chemistry.mould', [0, 0, 0]);
    const { width, height, depth } = createPiece(mould);
    expect(kg(alloy!.parts) / 8780).toBeGreaterThan(width! * height! * depth!);
  });
});

describe('moldes', () => {
  /** Funde un cubo en el crisol, y lo vierte en el molde. */
  async function pourInto(mould: EntityRecord, side: number, materialId: MaterialId = 'tin') {
    const cup = crucible();
    const metal = cube([0, 0.02 + side / 2, 0], side, materialId);
    const all = await play([cup, metal, mould]);
    const { game, run, melt } = all;
    melt(metal, 150);
    run(0.3);
    expect(game.castings.get(metal.id)?.cup?.id).toBe(cup.id);
    expect(game.carry(cup.id, HAND)).toBe(true);
    run(0.2);
    expect(game.canPourMetal(mould)).toBe(true);
    expect(game.pourMetal(mould)).toBe(true);
    run(1);
    // El chorro cae dentro del molde.
    const { from } = game.metalStream!;
    const [x, , z] = mould.transform.position;
    const model = getPart(mould.type).chemical!(mould.params);
    const [gx, gz] = (model.kind === 'mould' && model.gate) || [0, 0];
    expect(Math.hypot(from[0] - x - gx, from[2] - z - gz)).toBeLessThan(0.015);
    run(1);
    expect(game.castings.get(metal.id)?.cup?.id).toBe(mould.id);
    return { ...all, metal, cup };
  }

  it('lleno y frío da un engranaje del metal que se vertió, y lo que sobra rebosa', async () => {
    const mould = put(
      'chemistry.mould',
      [1, 0.05, 0],
      { pattern: 2, size: 0.08, height: 0.01 },
      true,
    );
    const { game, world, run, metal, heat } = await pourInto(mould, 0.04);
    expect(game.takeOverflow()).toBeGreaterThan(0.1);
    expect(game.unmould(mould)).toBeNull();
    expect(run(400, () => game.mouldOf(mould)!.ready)).toBeLessThan(400);
    const { piece, sources, celsius } = game.unmould(mould)!;
    expect(game.canUnmould(mould)).toBe(true);
    // Aún quema, y sigue así fuera.
    expect(celsius).toBeGreaterThan(100);
    expect(piece.type).toBe('mechanics.gear');
    expect(piece.materialId).toBe('tin');
    expect(piece.params.teeth).toBe(16);
    expect(sources).toEqual([metal.id]);
    // Pasa a ser una pieza del laboratorio, en lugar del cubo.
    const rest = Object.fromEntries(
      Object.entries(world.entities).filter(([id]) => id !== metal.id),
    );
    game.sync({
      ...world,
      entities: { ...rest, [piece.id]: piece },
      running: [...world.running.filter((id) => id !== metal.id), piece.id],
    });
    game.keepHot(piece, celsius);
    run(0.2);
    expect(heat.coreOf(piece.id)).toBeGreaterThan(100);
    expect(game.mouldOf(mould)).toBeNull();
    expect(game.castings.size).toBe(0);
    expect(game.canCarry(piece)).toBe(true);
    run(1);
    expect(game.poseOf(piece.id)!.position[1]).toBeLessThan(0.12);
  }, 180_000);

  it('con el contorno dibujado sale una pieza a medida igual, con sus agujeros', async () => {
    const drawn = sketchParams(
      {
        corners: [
          [0, 0],
          [0.02, 0],
          [0.02, 0.04],
          [0.06, 0.04],
          [0.06, 0.06],
          [0, 0.06],
        ].map(([x, z]) => ({ at: [x!, z!] as const })),
        holes: [{ center: [0.01, 0.05], radius: 0.004 }],
        hub: true,
      },
      'profile',
    );
    const mould = put('chemistry.sketch-mould', [1, 0.05, 0], { ...drawn, height: 0.01 }, true);
    const { game, run } = await pourInto(mould, 0.03);
    expect(run(400, () => game.mouldOf(mould)!.ready)).toBeLessThan(400);
    const { piece } = game.unmould(mould)!;
    expect(piece.type).toBe('custom.profile');
    const model = getPart(mould.type).chemical!(mould.params);
    if (model.kind !== 'mould') throw new Error('No es un molde');
    // 20 cm² de la L, menos el agujero, por 1 cm.
    expect(solidVolumeOf(piece)).toBeCloseTo(volumeOf(model.shape(0.01)), 9);
    expect(solidVolumeOf(piece)).toBeGreaterThan(19e-6);
    expect(solidVolumeOf(piece)).toBeLessThan(20e-6);
    // Se monta en un eje por el mismo agujero.
    expect(mountOf(piece)).toBe('hinge');
    // Se vierte en el hueco, no en el rincón de la L, que es pared.
    const [x, z] = model.gate!;
    expect(x < -0.01 || z > 0.01).toBe(true);
  }, 180_000);

  it('a medio llenar solo da un trozo, que se puede coger', async () => {
    const mould = put('chemistry.mould', [1, 0.05, 0], {}, true);
    const { game, run, metal } = await pourInto(mould, 0.03);
    expect(game.takeOverflow()).toBe(0);
    expect(run(400, () => game.mouldOf(mould)!.solid)).toBeLessThan(400);
    expect(game.mouldOf(mould)!.filled).toBeLessThan(0.5);
    expect(game.unmould(mould)).toBeNull();
    game.release(null);
    expect(game.carry(metal.id, HAND)).toBe(true);
    expect(game.mouldOf(mould)).toBeNull();
  }, 180_000);

  it('el metal que se vuelve a fundir fuera pierde la forma', async () => {
    const mould = put('chemistry.mould', [1, 0.05, 0], {}, true);
    const { game, run, metal, heat } = await pourInto(mould, 0.03);
    run(400, () => game.mouldOf(mould)!.solid);
    game.release(null);
    game.carry(metal.id, HAND);
    game.release([2, 0, 0]);
    run(0.5);
    heat.give(game.pieceOf(metal), 1e5, 20);
    run(0.5);
    expect(game.castings.get(metal.id)!.spread).toBe(true);
  }, 180_000);
});
