import { describe, expect, it } from 'vitest';
import { PRESS, punchOf, supportOf } from '@/game/level/press';
import { IDENTITY, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { buildableMaterials } from '@/materials/catalog';
import { CRUSHABLES, yieldForce } from '@/systems/materials/crushing';
import { crushableOf, lawOf } from '@/systems/materials/crushLaws';
import { GameRuntime } from './GameRuntime';
import { Press } from './Press';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };

function crush(is: string, seconds = 60) {
  const press = new Press();
  press.load(CRUSHABLES.findIndex((one) => one.is === is));
  press.press();
  for (let i = 0; i < seconds * 60 && press.phase === 'down'; i++) press.step(1 / 60);
  return press;
}
const settle = (press: Press) => {
  for (let i = 0; i < 1200 && press.isMoving; i++) press.step(1 / 60);
};

describe('prensa', () => {
  it('con el acero llega a su tope antes de dejarlo plano, y se para sola', () => {
    const press = crush('steel');
    expect(press.hasMaxed).toBe(true);
    expect(press.record.most).toBe(PRESS.most);
    expect(press.record.yielded).toBeCloseTo(250e6 * CRUSHABLES[0]!.area, 0);
    expect(press.record.strain).toBeGreaterThan(0.2);
    expect(press.record.strain).toBeLessThan(0.7);
    settle(press);
    expect(press.headAt(1)).toBe(PRESS.top);
  });

  it('el hormigón se rompe y la fuerza cae', () => {
    const { isBroken, record } = crush('concrete', 8);
    expect(isBroken).toBe(true);
    const peak = record.samples.findIndex(([, force]) => force === record.yielded);
    expect(record.samples[peak + 1]![1]).toBeLessThan(record.yielded! * 0.1);
  });

  it('la goma recupera su altura, y el aluminio no', () => {
    for (const [is, comesBack] of [
      ['rubber', true],
      ['aluminium', false],
    ] as const) {
      const press = crush(is, 6);
      expect(press.record.strain, is).toBeGreaterThan(0.15);
      press.raise();
      settle(press);
      if (comesBack) expect(press.left).toBeCloseTo(press.specimen.height, 6);
      else expect(press.left).toBeLessThan(press.specimen.height * 0.85);
    }
  });

  it('el coche acaba en un palmo de chatarra', () => {
    const press = crush('car');
    expect(press.left).toBeLessThan(0.25);
    expect(press.record.energy).toBeGreaterThan(300e3);
  });

  it('a mitad se puede subir y volver a apretar: sigue donde iba', () => {
    const press = crush('foam', 5);
    const { strain } = press.record;
    expect(strain).toBeGreaterThan(0.1);
    press.raise();
    settle(press);
    press.press();
    for (let i = 0; i < 600 && press.force === 0; i++) press.step(1 / 60);
    expect(press.record.strain).toBeGreaterThan(strain);
    expect(press.record.strain).toBeLessThan(strain + 0.01);
    expect(press.headAt(1)).toBeCloseTo(
      supportOf(press.specimen) + punchOf(press.specimen) + press.left,
      6,
    );
  });
});

describe('piezas del jugador en la prensa', () => {
  const at = (height: number): Vec3 => [PRESS.x, PRESS.bed + height / 2, PRESS.z];
  const lab = async (pieces: readonly EntityRecord[], simulating = false) => {
    const world: WorldDocument = {
      ...createStarterWorld(),
      ...{ connections: {}, controls: {}, programs: {}, running: [] },
      entities: Object.fromEntries(pieces.map((one) => [one.id, one])),
    };
    const game = await GameRuntime.create(createWorkshop(), world);
    if (simulating) game.setPhase('running');
    return game;
  };
  const box = (materialId: EntityRecord['materialId'], name = 'Bloque') =>
    createEntity('primitive.box', {
      ...{ name, materialId, params: { width: 0.2, height: 0.2, depth: 0.2 } },
      transform: { position: at(0.2) },
    });

  it('un bloque de acero cede con su límite por su área, y al reiniciar vuelve entero', async () => {
    const mine = box('steel');
    const game = await lab([mine]);
    expect(game.onPress).toEqual([mine.id]);
    expect(game.feedPress(game.onPress)).toBeNull();
    expect(game.isGone(mine.id)).toBe(true);
    expect(game.onPress).toEqual([]);
    const { crusher } = game;
    crusher.press();
    for (let i = 0; i < 900 && crusher.phase === 'down'; i++) game.advance(1 / 60, STILL);
    expect(crusher.record.yielded).toBeCloseTo(250e6 * 0.04, 0);
    // Se ensancha y se endurece: antes de quedar plano ya pide más de 2000 t.
    expect(crusher.record.most).toBe(PRESS.most);
    expect(crusher.record.strain).toBeGreaterThan(0.08);
    game.restart();
    expect(game.isGone(mine.id)).toBe(false);
    expect(crusher.own).toBeNull();
    game.dispose();
  });

  it('también con la simulación en marcha, y quitándola del laboratorio', async () => {
    const mine = box('glass');
    const game = await lab([mine], true);
    for (let i = 0; i < 30; i++) game.advance(1 / 60, STILL);
    expect(game.feedPress(game.onPress)).toBeNull();
    expect(game.isGone(mine.id)).toBe(true);
    expect(game.crusher.specimen.kind).toBe('brittle');
    game.sync({ ...createStarterWorld(), entities: {}, connections: {}, running: [] });
    expect(game.crusher.own).toBeNull();
    game.dispose();
  });

  for (const simulating of [false, true])
    it(`se puede sacar: queda entera al lado, y la prensa no la vuelve a coger${simulating ? ', también en marcha' : ''}`, async () => {
      const [mine, other] = [box('steel'), box('wood', 'Otro')];
      const game = await lab([mine], simulating);
      if (simulating) for (let i = 0; i < 30; i++) game.advance(1 / 60, STILL);
      expect(game.feedPress(game.onPress)).toBeNull();
      game.crusher.press();
      for (let i = 0; i < 300; i++) game.advance(1 / 60, STILL);
      const moved = game.takeFromPress();
      expect(moved.map(({ id }) => id)).toEqual([mine.id]);
      const entities = Object.fromEntries(moved.map((one) => [one.id, one]));
      game.sync({ ...createStarterWorld(), entities, connections: {}, running: [] });
      for (let i = 0; i < 60; i++) game.advance(1 / 60, STILL);
      expect(game.crusher.own).toBeNull();
      expect(game.isGone(mine.id)).toBe(false);
      expect(game.onPress).toEqual([]);
      const [x, y] = game.poseOf(mine.id)!.position;
      expect(x).toBeGreaterThan(PRESS.x + PRESS.half.x + 1);
      expect(y).toBeCloseTo(0.1, 1);
      // Si ese sitio ya está cogido, la siguiente va más allá.
      game.sync({
        ...createStarterWorld(),
        ...{ entities: { ...entities, [other.id]: other }, connections: {}, running: [] },
      });
      expect(game.feedPress([other.id])).toBeNull();
      expect(game.takeFromPress()[0]!.transform.position[0]).toBeGreaterThan(x + 1);
      game.dispose();
    });

  it('lo que no cabe se queda donde está', async () => {
    const big = createEntity('primitive.box', {
      params: { width: 1, height: 3, depth: 1 },
      transform: { position: at(3) },
    });
    const game = await lab([big]);
    expect(game.feedPress([big.id])).toMatch(/No cabe/);
    expect(game.isGone(big.id)).toBe(false);
    game.dispose();
  });

  it('todos los materiales tienen su ley, y una pieza hueca cede antes que una maciza', () => {
    for (const { id } of buildableMaterials) expect(lawOf(id).young, id).toBeGreaterThan(0);
    const bounds = { min: [-0.1, 0, -0.1], max: [0.1, 0.2, 0.1] } as const;
    const piece = (shape: PlacedShape['shape']) => [
      {
        materialId: 'steel' as const,
        shapes: [{ shape, position: [0, 0.1, 0] as Vec3, rotation: IDENTITY }],
      },
    ];
    const full = crushableOf('', piece({ kind: 'cylinder', radius: 0.1, height: 0.2 }), bounds);
    const hollow = crushableOf(
      '',
      piece({ kind: 'tube', radius: 0.1, innerRadius: 0.09, height: 0.2 }),
      bounds,
    );
    expect(yieldForce(full)!).toBeCloseTo(250e6 * Math.PI * 0.01, -3);
    expect(yieldForce(hollow)!).toBeLessThan(yieldForce(full)! * 0.2);
  });
});
