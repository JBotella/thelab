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
      programs: {},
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
    // Las del patio son de las muestras de renovables.
    const bulbs = piece(world, 'electric.bulb').filter(
      ({ transform }) => transform.position[0] < 0,
    );
    expect(bulbs).toHaveLength(2);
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

  it('el pulsador enciende el LED verde, y entonces el rojo parpadea', async () => {
    const world = createStarterWorld();
    const [button] = piece(world, 'automation.button');
    const [green, red] = piece(world, 'electronic.led');
    runtime = await GameRuntime.create(createWorkshop(), { ...world, running: [button!.id] });
    const run = (steps: number) => {
      for (let i = 0; i < steps; i++) runtime.advance(1 / 60, IDLE);
    };
    run(10);
    expect(runtime.brightnessOf(green!)).toBeLessThan(0.01);
    runtime.press(button!.id);
    run(10);
    runtime.press(null);
    let changes = 0;
    let was = runtime.brightnessOf(red!) > 0.5;
    for (let i = 0; i < 120; i++) {
      run(1);
      expect(runtime.brightnessOf(green!)).toBeGreaterThan(0.5);
      const lit = runtime.brightnessOf(red!) > 0.5;
      if (lit !== was) changes++;
      was = lit;
    }
    // En 2 s, cada medio segundo.
    expect(changes).toBe(4);
    expect(runtime.takeFailures()).toEqual([]);
  });
});
