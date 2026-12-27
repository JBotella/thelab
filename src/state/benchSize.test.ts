import { afterEach, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { toRealSize } from '@/editor/benchSize';
import { entityBounds, rescaleEntity } from '@/editor/transform';
import { createConnection } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { CHEMISTRY_BENCH, TOP } from '@/game/level/benches';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createHistory } from '@/editor/history';
import { countUndersized, resizeBenches } from './benchActions';
import { undo } from './editorActions';
import { useWorldStore } from './worldStore';

afterEach(() => useWorldStore.setState(createHistory(createStarterWorld())));

/** Como salían antes: a la quinta parte, con la base a `height` m sobre la mesa. */
function old(type: string, [dx, height, dz]: Vec3): EntityRecord {
  const small = rescaleEntity(createEntity(type), 0.2);
  const lift = small.transform.position[1] - entityBounds(small).min[1];
  const position: Vec3 = [CHEMISTRY_BENCH.x + dx, TOP + height + lift, CHEMISTRY_BENCH.z + dz];
  return { ...small, transform: { ...small.transform, position } };
}
const worldOf = (
  entities: EntityRecord[],
  connections: WorldDocument['connections'] = {},
): WorldDocument => ({
  ...createStarterWorld(),
  entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
  connections,
});
const grow = (world: WorldDocument) => toRealSize(world, () => true);
const sizeOf = (entity: EntityRecord) => {
  const { min, max } = entityBounds(entity);
  return max.map((n, i) => n - min[i as 0]);
};

it('crece sin despegarse de la mesa, y se deshace de una vez', () => {
  const pieces = [old('chemistry.torch', [0, 0, 0.3]), old('chemistry.furnace', [1, 0, 0.3])];
  useWorldStore.setState(createHistory(worldOf(pieces)));
  expect(countUndersized(useWorldStore.getState().world)).toBe(2);
  resizeBenches();
  const { world } = useWorldStore.getState();
  expect(countUndersized(world)).toBe(0);
  expect(sizeOf(world.entities[pieces[0]!.id]!)[0]).toBeCloseTo(0.3, 5);
  for (const { id } of pieces) expect(entityBounds(world.entities[id]!).min[1]).toBeCloseTo(TOP, 5);
  undo();
  expect(useWorldStore.getState().world.entities).toEqual(worldOf(pieces).entities);
});

it('un vaso sobre su placa sigue encima de ella', () => {
  const heater = old('chemistry.heater', [0, 0, 0]);
  const top = entityBounds(heater).max[1];
  const beaker = old('chemistry.beaker', [0.005, top - TOP + 0.001, 0]);
  const { world, cramped } = grow(worldOf([heater, beaker]));
  expect(cramped).toEqual([]);
  const [below, above] = [heater, beaker].map(({ id }) => entityBounds(world.entities[id]!));
  expect(above!.min[1] - below!.max[1]).toBeGreaterThanOrEqual(0);
  expect(above!.min[1] - below!.max[1]).toBeLessThan(0.005);
});

it('lo unido crece junto, con su unión, y lo unido a una máquina no cambia', () => {
  const [a, b] = [old('chemistry.tub', [0, 0, 0]), old('chemistry.tube', [0.15, 0, 0])];
  const weld = createConnection('weld', b.id, a.id, { anchorA: [0, -0.02, 0] });
  const joined = grow(worldOf([a, b], { [weld.id]: weld })).world;
  expect(joined.connections[weld.id]!.anchorA[1]).toBeCloseTo(-0.045, 6);
  const gap = (w: WorldDocument) =>
    w.entities[b.id]!.transform.position[0] - w.entities[a.id]!.transform.position[0];
  expect(gap(joined)).toBeCloseTo(0.15 * 2.25, 6);

  const gear = old('mechanics.gear', [0, 0, 0]);
  const held = createConnection('weld', b.id, gear.id);
  expect(grow(worldOf([gear, b], { [held.id]: held })).resized).toBe(0);
});

it('no toca lo que se cambió a mano ni las máquinas, y avisa de lo que no cabe', () => {
  const custom = old('chemistry.beaker', [0, 0, 0]);
  const wide = { ...custom, params: { ...custom.params, radius: 0.1, height: 0.2 } };
  expect(grow(worldOf([wide, old('motor.electric', [1, 0, 0])])).resized).toBe(0);

  const close = [old('chemistry.beaker', [0, 0, 0]), old('chemistry.beaker', [0.1, 0, 0])];
  const { resized, cramped } = grow(worldOf(close));
  expect([resized, cramped.length]).toEqual([1, 1]);
});

it('un prisma crece desde su eje, sin correrse', () => {
  const prism = old('optics.prism', [0, 0, 0]);
  const { position } = grow(worldOf([prism])).world.entities[prism.id]!.transform;
  expect(position[0]).toBeCloseTo(prism.transform.position[0], 6);
  expect(position[2]).toBeCloseTo(prism.transform.position[2], 6);
});

it('una lente conserva su foco, y queda a la altura del láser', () => {
  const [laser, lens] = [old('optics.laser', [0, 0, 0]), old('optics.converging', [0.4, 0, 0])];
  const { world } = grow(worldOf([laser, lens]));
  const [one, two] = [world.entities[laser.id]!, world.entities[lens.id]!];
  expect(two.params.focal).toBeCloseTo(0.16, 6);
  expect(two.params.radius).toBeCloseTo(0.06, 6);
  expect(one.transform.position[1]).toBeCloseTo(two.transform.position[1], 5);
});
