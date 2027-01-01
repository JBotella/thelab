import { afterEach, describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { DOME } from '@/game/level/dimensions';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from './GameRuntime';

const level = createWorkshop();
let runtime: GameRuntime;
afterEach(() => runtime.dispose());
async function start(position: Vec3) {
  runtime = await GameRuntime.create(
    { ...level, spawn: { ...level.spawn, position } },
    { ...createStarterWorld(), entities: {}, connections: {} },
  );
}
/** Andando hacia el este, o parado. */
const run = (seconds: number, forward = 0) => {
  const intent = { forward, strafe: 0, jump: false, sprint: false, yaw: -Math.PI / 2 };
  for (let i = 0; i < seconds * 60; i++) runtime.advance(1 / 60, intent);
};
const door = () => runtime.domeDoors[0]!;
// Al lado del pupitre, que está delante de la puerta.
const INSIDE: Vec3 = [DOME.x + 4, 0.05, DOME.z + 0.6];

describe('puerta del planetario', () => {
  it('abierta se sale; cerrada, no; y desde dentro se vuelve a abrir', async () => {
    await start(INSIDE);
    door().setOpen(false);
    run(3);
    expect(door().slideAt(1)).toBe(0);
    run(3, 1);
    expect(runtime.player.position[0]).toBeLessThan(DOME.x + DOME.radius);
    door().setOpen(true);
    run(3);
    run(2, 1);
    expect(runtime.player.position[0]).toBeGreaterThan(DOME.x + DOME.radius + 1);
  });

  it('si al cerrarse encuentra a alguien, vuelve a abrirse', async () => {
    await start([DOME.x + 5.85, 0.05, DOME.z]);
    door().setOpen(false);
    run(3);
    expect(door().isOpen).toBe(true);
    expect(door().takeObstructed()).toBe(true);
  });
});
