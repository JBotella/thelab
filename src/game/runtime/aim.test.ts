import { afterEach, describe, expect, it } from 'vitest';
import { quatFromEuler, rotate, type Vec3 } from '@/core/math';
import { CABIN_HEIGHT, createJetPlane, createPlane } from '@/experiments/aircraft';
import { createStarterWorld } from '@/game/level/starterWorld';
import { ROAD } from '@/game/level/road';
import { createWorkshop } from '@/game/level/workshop';
import type { PlayerIntent } from '@/game/player/Player';
import { GameRuntime } from './GameRuntime';

const STILL: PlayerIntent = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const runtimes: GameRuntime[] = [];
afterEach(() => runtimes.splice(0).forEach((runtime) => runtime.dispose()));

async function plane({ z = 60, isJet = false } = {}) {
  const seat = {
    position: [ROAD.x, CABIN_HEIGHT, z] as Vec3,
    rotation: quatFromEuler(0, Math.PI, 0),
  };
  const { cabin, entities, connections } = isJet ? createJetPlane(seat) : createPlane(seat);
  const world = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((piece) => [piece.id, piece])),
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
  return { game, cabin, run, axis, reading: () => game.vehicleOf(cabin.id)! };
}

describe('hacia donde se mira', () => {
  it.each([true, false])(
    'el avión va y se queda en ese rumbo, sube y baja (a reacción: %s)',
    async (isJet) => {
      const { game, cabin, run, axis, reading } = await plane({ isJet });
      game.board(cabin.id);
      run(isJet ? 12 : 16, { forward: 1, aim: { yaw: Math.PI, pitch: 0 } });
      expect(reading().grounded).toBe(0);
      run(isJet ? 6 : 12, { forward: 1, aim: { yaw: Math.PI, pitch: 0.15 } });
      expect(game.flown!.course.pitch).toBeCloseTo(0.15, 1);
      const { altitude } = reading().flight!;
      expect(altitude).toBeGreaterThan(40);
      for (const yaw of [Math.PI / 2, Math.PI, -Math.PI / 2]) {
        let worst = 0;
        run(24, { forward: 1, aim: { yaw, pitch: 0 } });
        run(5, { forward: 1, aim: { yaw, pitch: 0 } }, () => {
          worst = Math.max(worst, Math.abs(Math.sin(game.flown!.course.yaw - yaw)));
        });
        // Llega, y no se pasa de un lado a otro.
        expect(Math.cos(game.flown!.course.yaw - yaw)).toBeGreaterThan(0.99);
        expect(worst).toBeLessThan(0.08);
        expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.95);
      }
      expect(reading().flight!.altitude).toBeGreaterThan(altitude - 25);
      run(3, { forward: 1, aim: { yaw: -Math.PI / 2, pitch: -0.1 } });
      expect(game.flown!.course.pitch).toBeCloseTo(-0.1, 1);
    },
    // Son minutos de vuelo: con el equipo ocupado pasa del minuto.
    150_000,
  );

  it('con medio gas va más despacio', async () => {
    const speeds: number[] = [];
    for (const forward of [0.5, 1]) {
      const { game, cabin, run, reading } = await plane({ isJet: true });
      game.board(cabin.id);
      run(25, { forward, aim: { yaw: Math.PI, pitch: 0 } });
      speeds.push(reading().speed);
    }
    expect(speeds[0]!).toBeGreaterThan(20);
    expect(speeds[0]!).toBeLessThan(speeds[1]! * 0.85);
  });

  it('aterriza apuntando un poco hacia abajo, sin gas', async () => {
    // Pasado el arco de los 400 m, para no chocar con él.
    const { game, cabin, run, axis, reading } = await plane({ isJet: true, z: 620 });
    game.board(cabin.id);
    run(9, { forward: 1, aim: { yaw: Math.PI, pitch: 0 } });
    let worst = 1;
    for (let i = 0; i < 400 && Math.abs(reading().speed) > 2; i++) {
      const isDown = reading().grounded > 0;
      run(
        0.1,
        { forward: isDown ? -1 : 0, aim: { yaw: Math.PI, pitch: isDown ? 0 : -0.05 } },
        () => {
          worst = Math.min(worst, axis([0, 1, 0])[1]);
        },
      );
    }
    expect(reading().grounded).toBe(3);
    expect(worst).toBeGreaterThan(0.8);
  });
});
