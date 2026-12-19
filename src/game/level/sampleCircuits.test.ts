import { afterEach, describe, expect, it } from 'vitest';
import { add, rotate, scale } from '@/core/math';
import type { WorldDocument } from '@/entities/types';
import { GameRuntime } from '@/game/runtime/GameRuntime';
import { createStarterWorld } from './starterWorld';
import { createWorkshop } from './workshop';

const IDLE = { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 };
let runtime: GameRuntime;
afterEach(() => runtime.dispose());

const piece = (world: WorldDocument, type: string) =>
  Object.values(world.entities).filter((entity) => entity.type === type);

describe('circuitos de muestra', () => {
  it('los enchufes están pegados a la pared y miran a la sala', async () => {
    const world = createStarterWorld();
    runtime = await GameRuntime.create(createWorkshop(), {
      ...world,
      entities: {},
      connections: {},
    });
    runtime.advance(0.1, IDLE);
    const outlets = piece(world, 'electric.outlet');
    expect(outlets.length).toBeGreaterThan(3);
    for (const { transform, params, anchored } of outlets) {
      expect(anchored).toBe(true);
      const out = rotate(transform.rotation, [0, 1, 0]);
      const origin = add(transform.position, scale(out, 0.4));
      const hit = runtime.pick(origin, scale(out, -1))!;
      const behind = Math.hypot(...add(hit.point, scale(origin, -1)));
      expect(behind).toBeCloseTo(0.4 + params.height! / 2, 2);
    }
  });

  it('las dos bombillas lucen: una al cerrar el interruptor y otra por el transformador', async () => {
    const world = createStarterWorld();
    const [toggle] = piece(world, 'electric.switch');
    const bulbs = piece(world, 'electric.bulb');
    const running = [...piece(world, 'electric.battery'), ...piece(world, 'electric.transformer')];
    runtime = await GameRuntime.create(createWorkshop(), {
      ...world,
      running: running.map(({ id }) => id),
      controls: { [toggle!.id]: 1 },
    });
    runtime.advance(0.1, IDLE);
    for (const { id } of bulbs) {
      const { voltage, current } = runtime.readingOf(id)!;
      expect(Math.abs(voltage * current)).toBeGreaterThan(17);
      expect(Math.abs(voltage * current)).toBeLessThan(21);
    }
  });
});
