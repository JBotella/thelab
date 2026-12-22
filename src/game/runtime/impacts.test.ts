import { afterEach, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { createEntity } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from './GameRuntime';

const IDLE = { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 };
let runtime: GameRuntime;
afterEach(() => runtime.dispose());

async function drop(position: Vec3) {
  const box: EntityRecord = createEntity('primitive.box', {
    materialId: 'steel',
    params: { width: 0.3, height: 0.3, depth: 0.3 },
    transform: { position },
  });
  runtime = await GameRuntime.create(createWorkshop(), {
    ...createStarterWorld(),
    entities: { [box.id]: box },
    connections: {},
  });
  runtime.setPhase('running');
  const impacts = [];
  for (let i = 0; i < 90; i++) {
    runtime.advance(1 / 60, IDLE);
    impacts.push(...runtime.takeImpacts());
  }
  return impacts;
}

it('una pieza que cae suena al dar en el suelo, y una que reposa no', async () => {
  const fallen = await drop([0, 2, 0]);
  expect(fallen.length).toBeGreaterThan(0);
  expect(fallen[0]).toMatchObject({ materialId: 'steel' });
  // Desde 1,85 m llega a unos 6 m/s.
  expect(Math.max(...fallen.map(({ speed }) => speed))).toBeGreaterThan(4);
  runtime.dispose();
  expect(await drop([0, 0.15, 0])).toEqual([]);
});
