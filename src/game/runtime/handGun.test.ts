import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { AMMO } from '@/entities/ballistics/data';
import { createEntity, getPart } from '@/entities/registry';
import type { EntityRecord, PartParams } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { changeAmmo, gunSettings } from '@/state/handGun';
import { useSessionStore } from '@/state/sessionStore';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const HAND: Vec3 = [0.62, 0.17, -0.15];
const EYE: Vec3 = [4, 1.6, 0];
let game: GameRuntime;
afterEach(() => game.dispose());

const loaded = (name: string): PartParams => ({
  ...Object.fromEntries(getPart('ballistics.gun').params.map((one) => [one.key, one.default])),
  ammo: AMMO.findIndex((one) => one.name === name),
});
async function play(entities: EntityRecord[] = []) {
  game = await GameRuntime.create(createWorkshop(), {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    ...{ connections: {}, controls: {}, programs: {} },
    running: entities.map(({ id }) => id),
  });
}
const run = (seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, STILL);
};
/** Mirando desde los ojos hacia un punto. */
function shoot(at: Vec3): boolean {
  const way = at.map((n, i) => n - EYE[i]!) as unknown as Vec3;
  const long = Math.hypot(...way);
  const along = way.map((n) => n / long) as unknown as Vec3;
  const flat = Math.hypot(along[0], along[2]);
  game.aimGun(EYE, along, [-along[2] / flat, 0, along[0] / flat], HAND);
  return game.handGun.fire();
}
const board = (x: number) =>
  createEntity('primitive.box', {
    name: 'Tabla',
    materialId: 'wood',
    params: { width: 0.04, height: 1.4, depth: 1.4 },
    transform: { position: [x, 0.705, 0] },
  });

describe('el cañón de mano', () => {
  it('sin llevarlo no dispara; con él, da donde se mira y enseguida', async () => {
    const plank = board(0);
    await play([plank]);
    run(0.3);
    expect(shoot([0, 1, 0.2])).toBe(false);
    game.handGun.load(loaded('9 mm Parabellum'));
    expect(shoot([0, 1, 0.2])).toBe(true);
    run(0.15);
    const { gun } = game.handGun;
    const [mark] = gun.marks;
    expect(mark!.id).toBe(plank.id);
    expect(mark!.at[1]).toBeCloseTo(1 - 0.705, 1);
    expect(mark!.at[2]).toBeCloseTo(0.2, 1);
    // El agujero queda en la cara, mire desde donde mire.
    expect(mark!.way[0]).toBeCloseTo(1, 2);
    run(0.8);
    expect(gun.result).toMatch(/atraviesa Tabla/);
  });

  it('en la pared deja su marca, y no dispara más deprisa de lo que carga', async () => {
    await play();
    game.handGun.load(loaded('9 mm Parabellum'));
    expect(shoot([12, 2, 1])).toBe(true);
    expect(shoot([12, 2, 1])).toBe(false);
    run(1);
    expect(game.handGun.gun.marks).toHaveLength(1);
    expect(game.handGun.gun.marks[0]!.id).toBeNull();
    expect(shoot([12, 2, 1])).toBe(true);
  });

  it('al maniquí le entra la bala, como con el fijo', async () => {
    const dummy = createEntity('ballistics.dummy', { transform: { position: [0, 0.875, 0] } });
    await play([dummy]);
    run(0.3);
    game.handGun.load(loaded('9 mm Parabellum'));
    shoot([0, 1.3, 0]);
    run(1);
    const shots = game.gaugeOf(dummy.id)!.quantities.find(({ key }) => key === 'shots')!.value;
    expect(shots).toBe(1);
  });

  it('pegado a algo, la boca no se mete dentro', async () => {
    await play([board(3.7)]);
    run(0.2);
    game.handGun.load(loaded('9 mm Parabellum'));
    shoot([3.7, 1, 0]);
    expect(game.handGun.gun.entity.transform.position[0]).toBeGreaterThan(3.72);
  });
});

describe('sus ajustes', () => {
  beforeEach(async () => {
    await play();
    useSessionStore.setState({ gun: loaded('9 mm Parabellum') });
  });
  afterEach(() => useSessionStore.setState({ gun: null }));
  const knob = (label: string) => gunSettings(game).find((one) => one.label === label)!;

  it('con la tecla cambia la munición, y al cambiarla vuelve a ser como viene', () => {
    const before = useSessionStore.getState().gun!.ammo!;
    const weight = knob('Peso de la bala');
    if (weight.kind === 'range') weight.set(20);
    expect(useSessionStore.getState().gun!.grams).toBe(20);
    changeAmmo(1);
    expect(useSessionStore.getState().gun).toMatchObject({
      ammo: (before + 1) % AMMO.length,
      grams: 0,
    });
  });

  it('cada mando, hasta sus extremos, da una bala que sale', () => {
    for (const one of gunSettings(game)) {
      if (one.kind !== 'range') continue;
      for (const to of [one.min, one.max]) {
        one.set(to);
        game.handGun.load(useSessionStore.getState().gun);
        const { round, charge } = game.handGun.gun.model;
        expect(round.speed * charge).toBeGreaterThan(0);
        expect(Number.isFinite(round.speed)).toBe(true);
      }
    }
  });
});
