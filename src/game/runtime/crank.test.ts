import { expect, it } from 'vitest';
import { createEntity } from '@/entities/registry';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };

it('el cigüeñal se dibuja girando seguido, aunque la pantalla vaya más deprisa que la física', async () => {
  const engine = createEntity('motor.cutaway', {
    anchored: true,
    transform: { position: [4, 0.4, 3] },
  });
  const game = await GameRuntime.create(createWorkshop(), {
    ...createStarterWorld(),
    entities: { [engine.id]: engine },
    connections: {},
    running: [engine.id],
    controls: {},
    programs: {},
  });
  for (let i = 0; i < 60; i++) game.advance(1 / 60, STILL);
  const turn = game.engineOf(engine.id)!.speed / 144;
  let before = game.crankOf(engine.id);
  for (let i = 0; i < 100; i++) {
    game.advance(1 / 144, STILL);
    const now = game.crankOf(engine.id);
    // Al acabar el ciclo vuelve a empezar.
    const moved = (now - before + 4 * Math.PI) % (4 * Math.PI);
    expect(moved).toBeCloseTo(turn, 5);
    before = now;
  }
  game.dispose();
});
