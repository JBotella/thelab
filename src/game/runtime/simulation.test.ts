import { afterEach, expect, it } from 'vitest';
import { quatFromEuler, type Vec3 } from '@/core/math';
import { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { getEntityMass } from '@/entities/mass';
import { createEntity, getEntityShapes, listParts, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import type { PlayerIntent } from '@/game/player/Player';
import { getMaterial } from '@/materials/catalog';
import { GameRuntime } from './GameRuntime';

const IDLE: PlayerIntent = { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 };
let runtime: GameRuntime;
let world: WorldDocument;
afterEach(() => runtime?.dispose());

async function start(entities: EntityRecord[], gravity: Vec3 = [0, -9.81, 0]) {
  world = {
    ...createStarterWorld(),
    simulation: { gravity },
    entities: Object.fromEntries(entities.map((e) => [e.id, e])),
    connections: {},
    running: [],
  };
  runtime = await GameRuntime.create(createWorkshop(), world);
}
function run(seconds: number, intent: Partial<PlayerIntent> = {}) {
  for (let i = 0; i < Math.round(seconds * 60); i++)
    runtime.advance(1 / 60, { ...IDLE, ...intent });
}
const part = (type: string, position: Vec3, options: EntityOptions = {}) =>
  createEntity(type, { ...options, transform: { position, ...options.transform } });
const box = (position: Vec3, options?: EntityOptions) => part('primitive.box', position, options);
const at = (entity: EntityRecord) => runtime.poseOf(entity.id)!.position;

it('cae con la aceleración de la gravedad y se apoya en el suelo', async () => {
  const cube = box([0, 4, 0], { materialId: 'concrete' });
  await start([cube]);
  run(0.5);
  expect(at(cube)[1]).toBe(4);

  runtime.setPhase('running');
  run(0.5);
  expect(runtime.motionOf(cube.id).speed).toBeCloseTo(9.81 * 0.5, 1);
  expect(4 - at(cube)[1]).toBeCloseTo((9.81 * 0.5 ** 2) / 2, 0);
  run(4);
  expect(at(cube)[1]).toBeCloseTo(0.5, 1);
  expect(runtime.moving).toBe(false);
});

it('la pausa conserva la velocidad y deja caminar al jugador', async () => {
  const cube = box([0, 4, 0]);
  await start([cube]);
  runtime.setPhase('running');
  run(0.4);
  runtime.setPhase('paused');
  const [height, speed] = [at(cube)[1], runtime.motionOf(cube.id).speed];
  const { elapsed } = runtime;
  const z = runtime.player.position[2];
  run(1, { forward: 1 });
  expect(at(cube)[1]).toBe(height);
  expect(runtime.elapsed).toBe(elapsed);
  expect(runtime.player.position[2]).toBeLessThan(z - 2);

  runtime.setPhase('running');
  run(1 / 60);
  expect(runtime.motionOf(cube.id).speed).toBeCloseTo(speed + 9.81 / 60, 1);
});

it('detener y reiniciar devuelven cada pieza a su sitio exacto', async () => {
  const cube = box([0, 4, 0], { transform: { rotation: quatFromEuler(0.3, 0.2, 0.5) } });
  await start([cube]);
  runtime.setPhase('running');
  run(2);
  runtime.restart();
  expect(runtime.poseOf(cube.id)).toEqual(cube.transform);
  expect(runtime.elapsed).toBe(0);
  run(1);
  expect(at(cube)[1]).toBeLessThan(3);
  runtime.setPhase('stopped');
  run(1);
  expect(runtime.poseOf(cube.id)).toEqual(cube.transform);
});

it('repetir la simulación da el mismo resultado', async () => {
  const pieces = [0, 1, 2, 3].map((i) => box([i * 0.3, 0.6 + i * 1.1, i * 0.1]));
  await start(pieces);
  const results = [0, 1].map(() => {
    runtime.setPhase('running');
    run(3);
    const result = pieces.map((piece) => at(piece));
    runtime.setPhase('stopped');
    return result;
  });
  results[0]!.forEach((position, i) =>
    position.forEach((value, axis) => expect(value).toBeCloseTo(results[1]![i]![axis]!, 2)),
  );
});

it('una pieza fija no cae y sostiene a otras', async () => {
  const shelf = part('primitive.plate', [0, 2, 0], { anchored: true });
  const cube = box([0, 3, 0]);
  await start([shelf, cube]);
  runtime.setPhase('running');
  run(3);
  expect(at(shelf)).toEqual([0, 2, 0]);
  expect(at(cube)[1]).toBeCloseTo(2.525, 1);
});

it('la fricción decide si algo resbala por una rampa', async () => {
  // Pendiente de 30°: hace falta un coeficiente mayor que tan 30° = 0,58 para no resbalar.
  const tilt = quatFromEuler(0, 0, -Math.PI / 6);
  const slide = async (materialId: 'rubber' | 'plastic') => {
    const ramp = part('primitive.plate', [0, 2, 0], {
      anchored: true,
      materialId,
      params: { width: 5 },
      transform: { rotation: tilt },
    });
    const normal = 0.025 + 0.1;
    const cube = box([Math.sin(Math.PI / 6) * normal, 2 + Math.cos(Math.PI / 6) * normal, 0], {
      materialId,
      params: { width: 0.4, height: 0.2, depth: 0.4 },
      transform: { rotation: tilt },
    });
    await start([ramp, cube]);
    runtime.setPhase('running');
    run(0.8);
    const distance = at(cube)[0] - cube.transform.position[0];
    runtime.dispose();
    return distance;
  };
  expect(await slide('rubber')).toBeLessThan(0.03);
  expect(await slide('plastic')).toBeGreaterThan(0.3);
  await start([]);
});

it('el caucho rebota más que el hormigón', async () => {
  const ball = (x: number, materialId: 'rubber' | 'concrete') =>
    part('primitive.sphere', [x, 2.3, 0], { materialId, params: { radius: 0.3 } });
  const [rubber, concrete] = [ball(-1, 'rubber'), ball(1, 'concrete')];
  await start([rubber, concrete]);
  runtime.setPhase('running');
  run(0.7);
  let [a, b] = [0, 0];
  for (let i = 0; i < 60; i++) {
    run(1 / 60);
    [a, b] = [Math.max(a, at(rubber)[1]), Math.max(b, at(concrete)[1])];
  }
  expect(a).toBeGreaterThan(b + 0.2);
});

it('sin gravedad flota, y al activarla cae', async () => {
  const cube = box([0, 2, 0]);
  await start([cube], [0, 0, 0]);
  runtime.setPhase('running');
  run(5);
  expect(at(cube)[1]).toBeCloseTo(2, 3);
  runtime.sync({ ...world, simulation: { gravity: [0, -1.62, 0] } });
  run(1);
  expect(2 - at(cube)[1]).toBeCloseTo(0.81, 1);
});

it('algo pequeño y rápido no atraviesa una plancha fina', async () => {
  const plate = part('primitive.plate', [0, 0.5, 0], { anchored: true, params: { height: 0.02 } });
  const bullet = part('primitive.sphere', [0, 7, 0], {
    materialId: 'steel',
    params: { radius: 0.03 },
  });
  await start([plate, bullet], [0, -400, 0]);
  runtime.setPhase('running');
  run(1);
  expect(at(bullet)[1]).toBeGreaterThan(0.5);
});

it('el jugador empuja lo ligero pero no lo pesado', async () => {
  const push = async (materialId: 'wood' | 'steel', size: number) => {
    const crate = box([4, size / 2, 5], {
      materialId,
      params: { width: size, height: size, depth: size },
    });
    await start([crate]);
    runtime.setPhase('running');
    run(2, { forward: 1 });
    const distance = 5 - at(crate)[2];
    runtime.dispose();
    return distance;
  };
  expect(await push('wood', 0.5)).toBeGreaterThan(0.5);
  expect(await push('steel', 1.2)).toBeLessThan(0.1);
  await start([]);
});

it('el jugador sale si una pieza reaparece sobre él', async () => {
  const cube = box([4, 0.5, 4], { materialId: 'wood' });
  await start([cube]);
  runtime.setPhase('running');
  runtime.sync({ ...world, entities: {} });
  // Hasta el centro del cubo: junto a su borde, se aparta el cubo.
  run(0.8, { forward: 1 });
  runtime.sync(world);
  runtime.restart();
  run(1);
  expect(runtime.player.position[1]).toBeCloseTo(1, 1);
});

it.each(listParts())('$name: la física usa la masa que muestra el inspector', async ({ type }) => {
  const entity = createEntity(type);
  const physics = await PhysicsWorld.create([0, 0, 0]);
  const { physical } = getMaterial(entity.materialId);
  const body = physics.addDynamicBody([
    { transform: entity.transform, shapes: getEntityShapes(entity), physical },
  ]);
  physics.step(1 / 60);
  expect(body.mass / getEntityMass(entity)).toBeCloseTo(1, 3);
  physics.dispose();
  await start([]);
});
