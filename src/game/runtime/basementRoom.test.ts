import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { boundsOf } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import { createEntity, getEntityShapes } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { BASEMENT } from '@/game/level/dimensions';
import { originOf } from '@/game/level/experiments';
import { TABLES } from '@/game/level/experiments/tables';
import { createStarterWorld } from '@/game/level/starterWorld';
import { AMMO } from '@/entities/ballistics/data';
import { addCopyOf, commitEntities, retune, swapNext } from '@/state/editorActions';
import { setRoom } from '@/state/solidRoom';
import { useWorldStore } from '@/state/worldStore';
import { GameRuntime } from './GameRuntime';
import { level } from './testing/tableSetup';

let runtime: GameRuntime;
const all = () => Object.values(useWorldStore.getState().world.entities);
const lowest = (piece: EntityRecord) => boundsOf(getEntityShapes(piece), piece.transform).min[1];

beforeAll(async () => {
  const world = { ...createStarterWorld(), entities: {}, connections: {} };
  runtime = await GameRuntime.create(level, world);
  runtime.advance(1 / 30, { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 });
  setRoom((pieces) => runtime.pushOut(pieces));
});
afterAll(() => {
  setRoom(null);
  runtime.dispose();
});
beforeEach(() => {
  const world = { ...createStarterWorld(), entities: {}, connections: {} };
  useWorldStore.setState({ world, editBase: null });
});

const put = (type: string, position: Vec3) => {
  const piece = createEntity(type, { transform: { position } });
  addCopyOf({ entities: [piece], connections: [], controls: {}, programs: {} });
  return all().at(-1)!;
};

it.each(['shooting', 'fireproof'] as const)('en la mesa «%s» se queda donde se pone', (key) => {
  const [x, y, z] = originOf(TABLES[key]).position;
  for (const type of [
    'ballistics.gun',
    'ballistics.fireTest',
    'primitive.box',
    'chemistry.torch',
  ]) {
    const piece = put(type, [x, y + 1, z]);
    expect(piece.transform.position[1], type).toBeCloseTo(y + 1, 2);
  }
});

it('cambiar la munición, en el inspector o con la tecla, no lo mueve del sitio', () => {
  const [x, y, z] = originOf(TABLES.shooting).position;
  const gun = put('ballistics.gun', [x, y + 0.1505, z]);
  const now = () => useWorldStore.getState().world.entities[gun.id]!;
  commitEntities([{ ...now(), params: { ...now().params, ammo: 3 } }]);
  expect(now().params.ammo).toBe(3);
  swapNext(gun.id);
  expect(now().params.ammo).toBe(4);
  // Lo retocado era para la de antes, y después de la última viene la primera.
  retune(gun.id, { grams: 20, ammo: AMMO.length - 1 });
  expect(now().params.grams).toBe(20);
  swapNext(gun.id);
  expect(now().params).toMatchObject({ ammo: 0, grams: 0 });
  swapNext(gun.id, -1);
  expect(now().params.ammo).toBe(AMMO.length - 1);
  expect(now().transform.position[1]).toBeCloseTo(gun.transform.position[1], 2);
});

it('lo que se hunde en el suelo del sótano sale a su suelo, y no al de la nave', () => {
  const piece = put('primitive.box', [-3, BASEMENT.floor + 0.1, -4]);
  expect(lowest(piece)).toBeCloseTo(BASEMENT.floor, 2);
});
