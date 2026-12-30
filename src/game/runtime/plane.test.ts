import { afterEach, describe, expect, it } from 'vitest';
import { quatFromEuler, rotate, type Vec3 } from '@/core/math';
import { CABIN_HEIGHT, createJetPlane, createPlane } from '@/experiments/aircraft';
import { createStarterWorld } from '@/game/level/starterWorld';
import { RINGS } from '@/game/level/rings';
import { ROAD } from '@/game/level/road';
import { createWorkshop } from '@/game/level/workshop';
import type { PlayerIntent } from '@/game/player/Player';
import { RUNWAY } from '@/lessons/catalog/flying';
import { GameRuntime } from './GameRuntime';

const STILL: PlayerIntent = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const runtimes: GameRuntime[] = [];
afterEach(() => runtimes.splice(0).forEach((runtime) => runtime.dispose()));

async function plane({ without = [] as string[], ailerons = 1, z = 60, isJet = false } = {}) {
  const seat = {
    position: [ROAD.x, CABIN_HEIGHT, z] as Vec3,
    rotation: quatFromEuler(0, Math.PI, 0),
  };
  const { cabin, entities, connections } = isJet
    ? createJetPlane(seat)
    : createPlane(seat, without);
  const pieces = entities.map((piece) =>
    piece.type === 'mechanics.wing' ? { ...piece, params: { ...piece.params, ailerons } } : piece,
  );
  const world = {
    ...createStarterWorld(),
    entities: Object.fromEntries(pieces.map((piece) => [piece.id, piece])),
    connections: Object.fromEntries(connections.map((link) => [link.id, link])),
    running: [cabin.id],
    controls: {},
    programs: {},
  };
  const game = await GameRuntime.create(createWorkshop(), world);
  runtimes.push(game);
  const run = (seconds: number, intent: Partial<PlayerIntent> = {}, each = () => {}) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      game.advance(1 / 60, { ...STILL, ...intent });
      each();
    }
  };
  const axis = (local: Vec3) => rotate(game.poseOf(cabin.id)!.rotation, local);
  const place = () => game.poseOf(cabin.id)!.position;
  return { game, cabin, pieces, run, axis, place, reading: () => game.vehicleOf(cabin.id)! };
}

describe('avioneta', () => {
  it('la lección la deja en la carretera', () => {
    expect(RUNWAY[0]).toBe(ROAD.x);
    expect(RUNWAY[2]).toBeGreaterThan(ROAD.from + 10);
  });

  it('se queda quieta de pie en sus tres ruedas, y nada se pisa', async () => {
    const { game, pieces, run, axis, place, reading } = await plane();
    const [, ...loads] = pieces;
    expect(game.overlapOf(loads, [])?.id ?? null).toBeNull();
    run(2);
    expect(reading().grounded).toBe(3);
    expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.995);
    expect(place()[1]).toBeCloseTo(CABIN_HEIGHT, 1);
  });

  it('despega, mantiene la altura sola, sube, gira hacia donde se le pide y se nivela', async () => {
    const { game, cabin, run, axis, reading } = await plane();
    game.board(cabin.id);
    let from = 0;
    run(20, { forward: 1 }, () => {
      if (reading().grounded === 0 && !from) from = reading().speed * 3.6;
      expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.8);
    });
    expect(from).toBeGreaterThan(50);
    expect(from).toBeLessThan(130);
    const { altitude } = reading().flight!;
    run(8, { forward: 1 });
    expect(Math.abs(reading().flight!.altitude - altitude)).toBeLessThan(6);
    run(4, { forward: 1, jump: true });
    expect(reading().flight!.altitude).toBeGreaterThan(altitude + 8);
    run(3, { forward: 1 });
    for (const strafe of [1, -1]) {
      const before = axis([0, 0, -1]);
      run(4, { forward: 1, strafe });
      const after = axis([0, 0, -1]);
      expect(Math.sign(before[2] * after[0] - before[0] * after[2])).toBe(-strafe);
      run(4, { forward: 1 });
      expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.95);
    }
  });

  it('sin cola no hay quien la gobierne', async () => {
    const { game, cabin, run, axis, reading } = await plane({ without: ['mechanics.tail'] });
    game.board(cabin.id);
    let [highest, worst] = [0, 1];
    run(25, { forward: 1 }, () => {
      highest = Math.max(highest, reading().flight?.altitude ?? 0);
      worst = Math.min(worst, axis([0, 1, 0])[1]);
    });
    expect(reading().flight?.lacks).toBe('tail');
    // O no despega, o da la vuelta.
    expect(highest < 3 || worst < 0.3).toBe(true);
  });

  it('sin alerones no se inclina a donde se le pide', async () => {
    /** Cuánto cambia su inclinación de pedir un lado a pedir el otro. */
    const answers: number[] = [];
    for (const ailerons of [0, 1]) {
      const leans: number[] = [];
      for (const strafe of [1, -1]) {
        const { game, cabin, run, axis } = await plane({ ailerons });
        game.board(cabin.id);
        run(12, { forward: 1 });
        run(1.5, { forward: 1, strafe });
        leans.push(axis([1, 0, 0])[1]);
      }
      answers.push(Math.abs(leans[0]! - leans[1]!));
    }
    expect(answers[1]!).toBeGreaterThan(0.7);
    expect(answers[0]!).toBeLessThan(0.1);
  });

  it('da la vuelta al circuito de aros, y el reloj se para al volver al primero', async () => {
    const { game, cabin, run, axis, place } = await plane();
    game.board(cabin.id);
    run(11, { forward: 1 });
    let done = false;
    let isBack = false;
    for (let i = 0; i < 1500 && !done; i++) {
      const rings = game.rings;
      if (rings?.state === 'done') {
        done = true;
        expect(rings.time).toBeGreaterThan(30);
        break;
      }
      const target = RINGS.rings[(rings?.next ?? 0) % RINGS.rings.length]!;
      const [x, y, z] = place();
      // Se apunta a un poco antes del aro, para entrar de frente; si se ha pasado, desde lejos.
      const { at, way } = target;
      const left = (at[0] - x) * way[0] + (at[2] - z) * way[2];
      if (left < 0) isBack = true;
      const lead = isBack ? 220 : Math.min(70, left * 0.45);
      const [dx, dz] = [at[0] - way[0] * lead - x, at[2] - way[2] * lead - z];
      if (Math.hypot(dx, dz) < 60) isBack = false;
      const ahead = axis([0, 0, -1]);
      const off = Math.atan2(ahead[2] * dx - ahead[0] * dz, ahead[0] * dx + ahead[2] * dz);
      // Con lo que ya sube o baja, dónde estará.
      const up = at[1] - y - (game.vehicleOf(cabin.id)?.flight?.climb ?? 0) * 1.5;
      run(0.1, {
        forward: 1,
        strafe: Math.max(-1, Math.min(1, -off * 2.5)),
        jump: up > 1,
        dive: up < -1,
      });
    }
    expect(done).toBe(true);
  });
});

describe('avión a reacción', () => {
  it('se queda de pie, y nada se pisa', async () => {
    const { game, pieces, run, axis, reading } = await plane({ isJet: true });
    for (const piece of pieces) expect(game.overlapOf([piece], [])?.id ?? null).toBeNull();
    run(2);
    expect(reading().grounded).toBe(3);
    expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.995);
  });

  it('despega solo con acelerar, corre el doble que la avioneta y gira a los dos lados', async () => {
    const { game, cabin, pieces, run, axis, reading } = await plane({ isJet: true });
    game.board(cabin.id);
    run(20, { forward: 1 }, () => expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.8));
    expect(reading().flight!.lacks).toBeNull();
    expect(reading().flight!.altitude).toBeGreaterThan(5);
    expect(reading().speed * 3.6).toBeGreaterThan(270);
    expect(reading().jets).toBeGreaterThan(0.95);
    expect(reading().rockets).toBeGreaterThan(0.8);
    run(3, { forward: 1, jump: true });
    run(4, { forward: 1 });
    for (const strafe of [1, -1]) {
      const before = axis([0, 0, -1]);
      run(3, { forward: 1, strafe });
      const after = axis([0, 0, -1]);
      expect(Math.sign(before[2] * after[0] - before[0] * after[2])).toBe(-strafe);
      run(4, { forward: 1 });
      expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.95);
    }
    // Su chorro no toca la cola.
    const tail = pieces.find(({ type }) => type === 'mechanics.tail')!;
    expect(game.isGone(tail.id)).toBe(false);
    expect(game.glowOf(tail.id)).toBeLessThan(40);
  });

  it('recién despegado puede girar sin tocar el suelo, y arriba se inclina más', async () => {
    const { game, cabin, run, axis, reading } = await plane({ isJet: true });
    game.board(cabin.id);
    run(14, { forward: 1 });
    let lowest = Infinity;
    run(8, { forward: 1, strafe: 1 }, () => {
      lowest = Math.min(lowest, reading().flight!.altitude);
    });
    expect(lowest).toBeGreaterThan(6);
    const low = axis([0, 1, 0])[1];
    run(4, { forward: 1, jump: true });
    run(4, { forward: 1, strafe: 1 });
    expect(axis([0, 1, 0])[1]).toBeLessThan(low - 0.2);
  });

  it('sin acelerar baja y aterriza de pie', async () => {
    const { game, cabin, run, axis, reading } = await plane({ isJet: true });
    game.board(cabin.id);
    run(9, { forward: 1 });
    expect(reading().grounded).toBe(0);
    let worst = 1;
    for (let i = 0; i < 400 && Math.abs(reading().speed) > 2; i++)
      run(0.1, reading().grounded > 0 ? { forward: -1 } : {}, () => {
        worst = Math.min(worst, axis([0, 1, 0])[1]);
      });
    expect(Math.abs(reading().speed)).toBeLessThan(3);
    expect(reading().grounded).toBe(3);
    expect(worst).toBeGreaterThan(0.8);
  });
});
