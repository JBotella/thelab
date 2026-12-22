import { afterEach, describe, expect, it } from 'vitest';
import { quatFromEuler, type Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const put = (type: string, position: Vec3, options: EntityOptions = {}, turn = 0) =>
  createEntity(type, {
    anchored: true,
    ...options,
    transform: { position, rotation: quatFromEuler(0, turn, 0) },
  });
const box = (position: Vec3, width: number, height: number, depth: number, materialId = 'wood') =>
  put('primitive.box', position, {
    params: { width, height, depth },
    materialId: materialId as EntityRecord['materialId'],
  });

let runtime: GameRuntime | null = null;
afterEach(() => runtime?.dispose());

async function shine(
  entities: EntityRecord[],
  controls: Record<string, number> = {},
  links: ConnectionRecord[] = [],
) {
  const empty = { ...createStarterWorld(), connections: {}, running: [] };
  const world = {
    ...empty,
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    controls,
  };
  runtime = await GameRuntime.create(createWorkshop(), world);
  runtime.advance(1 / 30, STILL);
  return runtime;
}
/** Donde un rayo corta un plano X. */
const reach = (points: readonly Vec3[], x: number) => {
  const [a, b] = points.slice(-2) as [Vec3, Vec3];
  return a[2] + ((b[2] - a[2]) * (x - a[0])) / (b[0] - a[0]);
};

describe('rayos de luz', () => {
  const laser = (params = {}) => put('optics.laser', [0, 0.2, 2], { params });

  it('va recto hasta lo primero opaco, y apagado no sale', async () => {
    const wall = box([3, 0.5, 2], 0.2, 1, 1);
    const source = laser();
    const [path] = (await shine([source, wall])).lightPaths;
    expect(path!.end).toBe(wall.id);
    expect(path!.points.at(-1)![0]).toBeCloseTo(2.9, 3);
    runtime!.dispose();
    expect((await shine([source, wall], { [source.id]: 0 })).lightPaths).toHaveLength(0);
  });

  it('un espejo a 45 grados lo gira 90', async () => {
    const wall = box([2, 0.5, 4], 1, 1, 0.2);
    const mirror = put('optics.mirror', [2, 0.2, 2], {}, Math.PI / 4);
    const [path] = (await shine([laser(), mirror, wall])).lightPaths;
    expect(path!.end).toBe(wall.id);
    expect(path!.points).toHaveLength(3);
  });

  it('un vidrio plano lo desplaza sin cambiar su dirección', async () => {
    const glass = box([2, 0.5, 2], 0.3, 1, 2, 'glass');
    const turned = {
      ...glass,
      transform: { ...glass.transform, rotation: quatFromEuler(0, 0.5, 0) },
    };
    const [path] = (await shine([laser(), turned, box([4, 0.5, 2], 0.2, 1, 3)])).lightPaths;
    const [a, b] = path!.points.slice(-2) as [Vec3, Vec3];
    expect(b[2]).toBeCloseTo(a[2], 4);
    expect(Math.abs(b[2] - 2)).toBeGreaterThan(0.04);
  });

  it.each([
    ['optics.converging', 1],
    ['optics.diverging', -1],
  ])('%s: tiene la distancia focal que se le pide', async (type, sign) => {
    const lens = put(type, [1, 0.2, 2], { params: { focal: 1 } });
    const wall = box([5, 0.5, 2], 0.2, 1, 3);
    const { lightPaths } = await shine([
      laser({ rays: 3, gap: 0.03, wavelength: 550 }),
      lens,
      wall,
    ]);
    const [first, middle, last] = lightPaths;
    expect(reach(middle!.points, 2)).toBeCloseTo(2, 4);
    // A una focal de la lente se juntan; si diverge, parecen salir de una focal antes.
    const focus = 1 + sign;
    expect(reach(first!.points, focus)).toBeCloseTo(2, 2);
    expect(reach(last!.points, focus)).toBeCloseTo(2, 2);
  });

  it('un prisma separa los colores: el violeta se desvía más', async () => {
    const lamp = put('optics.lamp', [0, 0.2, 2]);
    const prism = put('optics.prism', [1, 0.2, 2]);
    const { lightPaths } = await shine([lamp, prism]);
    const angles = lightPaths.map(({ points }) => {
      const [a, b] = points.slice(-2) as [Vec3, Vec3];
      return (Math.atan2(Math.abs(b[2] - a[2]), b[0] - a[0]) * 180) / Math.PI;
    });
    expect(angles).toHaveLength(7);
    expect(angles).toEqual([...angles].sort((a, b) => a - b));
    expect(angles[0]).toBeGreaterThan(50);
    expect(angles[6]! - angles[0]!).toBeGreaterThan(5);
  });

  it('girado 60 grados, la luz blanca rebota dentro del prisma y sale sin separarse', async () => {
    const prism = put('optics.prism', [1, 0.2, 2], {}, -Math.PI / 3);
    const { lightPaths } = await shine([put('optics.lamp', [0, 0.2, 2]), prism]);
    const ends = lightPaths.map(({ points }) => points.at(-1)!);
    expect(lightPaths.every(({ points }) => points.length === 5)).toBe(true);
    expect(Math.hypot(ends[0]![0] - ends[6]![0], ends[0]![2] - ends[6]![2])).toBeLessThan(0.01);
  });

  it('una divergente pegada a una convergente deshace lo que hace', async () => {
    const pair = ['optics.converging', 'optics.diverging'].map((type, i) =>
      put(type, [1 + i * 0.06, 0.2, 2], { params: { focal: 1 } }),
    );
    const wall = box([4, 0.5, 2], 0.2, 1, 3);
    const { lightPaths } = await shine([laser({ rays: 2, gap: 0.1 }), ...pair, wall]);
    const [a, b] = lightPaths.map(({ points }) => points.at(-1)![2]);
    // Sin la segunda, estarían a 0,2 m después de cruzarse.
    expect(b! - a!).toBeGreaterThan(0.08);
    expect(b! - a!).toBeLessThan(0.13);
  });

  it('enciende un sensor de luz, y algo en medio lo apaga', async () => {
    const sensor = createEntity('automation.light', {
      anchored: true,
      transform: { position: [3, 0.2, 2], rotation: quatFromEuler(0, 0, Math.PI / 2) },
    });
    const battery = put('electric.battery', [3, 0.3, 4]);
    const bulb = put('electric.bulb', [2, 0.3, 4]);
    const wire = (a: EntityRecord, from: string, b: EntityRecord, to: string) =>
      createConnection('wire', a.id, b.id, { terminals: [from, to] });
    const links = [
      wire(battery, '+', sensor, 'a'),
      wire(sensor, 'b', bulb, 'a'),
      wire(bulb, 'b', battery, '-'),
    ];
    const lit = async (extra: EntityRecord[]) => {
      const game = await shine([laser(), sensor, battery, bulb, ...extra], {}, links);
      game.setPhase('running');
      for (let i = 0; i < 10; i++) game.advance(1 / 60, STILL);
      return game.brightnessOf(bulb) > 0.5;
    };
    expect(await lit([])).toBe(true);
    runtime!.dispose();
    expect(await lit([box([2, 0.5, 2], 0.1, 1, 0.5)])).toBe(false);
  });
});
