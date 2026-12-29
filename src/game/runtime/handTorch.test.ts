import { afterEach, describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, PartParams } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import type { PlayerIntent } from '@/game/player/Player';
import { torchOf } from '@/systems/thermal/furnace';
import { GameRuntime } from './GameRuntime';

const STILL: PlayerIntent = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const TORCH = torchOf(createEntity('chemistry.torch'))!;

const runtimes: GameRuntime[] = [];
afterEach(() => runtimes.splice(0).forEach((runtime) => runtime.dispose()));

async function play(entities: EntityRecord[]) {
  const world = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: {},
    running: entities.map(({ id }) => id),
    controls: {} as Record<string, number>,
    programs: {},
  };
  const game = await GameRuntime.create(createWorkshop(), world);
  runtimes.push(game);
  return { game, world };
}
const put = (type: string, position: Vec3, params: PartParams = {}, materialId = 'steel') =>
  createEntity(type, { params, anchored: true, materialId, transform: { position } } as never);

describe('el soplete que se lleva es el mismo que estaba puesto', () => {
  const down = (game: GameRuntime) => game.pick([0, 2, 0], [0, -1, 0])?.target?.id ?? null;

  it('mientras se lleva no está en su sitio ni da llama, y al dejarlo vuelve', async () => {
    const torch = createEntity('chemistry.torch', {
      transform: { position: [0, 0.3, 0] },
      anchored: true,
    });
    const { game, world } = await play([torch]);
    const step = () => game.advance(1 / 60, STILL);
    const lit = { ...world, controls: { [torch.id]: 1 } };
    game.sync(lit);
    for (let i = 0; i < 30; i++) step();
    expect(down(game)).toBe(torch.id);
    expect(game.flameOf(torch.id)).not.toBeNull();

    game.stow(torch.id);
    for (let i = 0; i < 30; i++) step();
    expect(down(game)).not.toBe(torch.id);
    expect(game.isGone(torch.id)).toBe(true);
    expect(game.flameOf(torch.id)).toBeNull();

    // Aunque la partida se rehaga mientras tanto.
    game.sync({ ...lit, running: [] });
    step();
    expect(down(game)).not.toBe(torch.id);

    game.stow(null);
    step();
    expect(down(game)).toBe(torch.id);
    expect(game.isGone(torch.id)).toBe(false);
  });

  it('el soporte de la mesa no es una pieza', async () => {
    const { game } = await play([]);
    game.stow('torch');
    expect(game.stowed).toBe(false);
  });
});

describe('temperatura de lo que se calienta', () => {
  const heat = async (
    piece: EntityRecord,
    seconds: number,
    setup?: (game: GameRuntime) => void,
  ) => {
    const { game } = await play([piece]);
    setup?.(game);
    const [x, y, z] = piece.transform.position;
    const read = (lit: boolean) => {
      game.aimTorch(TORCH, [x, y, z + 0.8], [0, 0, -1], lit);
      game.advance(1 / 60, STILL);
      return game.torchTarget!;
    };
    const before = read(false);
    let after = before;
    for (let i = 0; i < seconds * 60; i++) after = read(true);
    return { game, before, after };
  };

  it('un engranaje: dice cuál es y se ve subir', async () => {
    const gear = put('mechanics.gear', [0, 1, 0], { teeth: 12, module: 0.01 });
    const { game, before, after } = await heat(gear, 20);
    expect(before.entity.id).toBe(gear.id);
    expect(before.celsius).toBeCloseTo(20, 0);
    expect(before.inside).toBeNull();
    expect(after.celsius).toBeGreaterThan(before.celsius + 4);
    // Donde da la llama está más caliente que por dentro.
    if (after.inside !== null) expect(after.celsius).toBeGreaterThan(after.inside);
    game.aimTorch(null);
    expect(game.torchTarget).toBeNull();
  });

  it('un vaso con agua: la suya y la del líquido', async () => {
    const beaker = put('chemistry.beaker', [0, 1, 0], {}, 'glass');
    const { after, before } = await heat(beaker, 20);
    expect(before.holdsLiquid).toBe(true);
    expect(before.inside).toBeCloseTo(20, 0);
    expect(after.inside!).toBeGreaterThan(before.inside! + 0.5);
  });

  it('la madera, en llamas', async () => {
    const { after } = await heat(
      put('primitive.box', [0, 1, 0], { width: 0.1, height: 0.1, depth: 0.1 }, 'wood'),
      15,
    );
    expect(after.burning).toBe(true);
  });
});
