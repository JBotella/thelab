import { afterEach, describe, expect, it } from 'vitest';
import { quatFromEuler, type Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity, getPart, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { emissivityOf } from './Heat';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(entities: EntityRecord[], links: ConnectionRecord[] = [], live = true) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: live ? entities.map(({ id }) => id) : [],
    controls: {},
    programs: {},
  };
  runtime?.dispose();
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, STILL);
  };
  const shown = (meter: EntityRecord) => game.meterOf(meter.id)!.celsius!;
  return { game, world, run, shown };
}
const put = (type: string, position: Vec3, params: PartParams = {}, options: EntityOptions = {}) =>
  createEntity(type, {
    params,
    anchored: true,
    ...options,
    transform: { position, ...options.transform },
  });

/** Placa de 230 V enchufada, con su enchufe lejos. */
const hotplate = (params: PartParams = {}) => {
  const outlet = put('electric.outlet', [3, 1, 2]);
  const heater = put('chemistry.heater', [0, 0.05, 0], params);
  const cord = createConnection('cord', outlet.id, heater.id, { terminals: ['+', '+'] });
  return { outlet, heater, cord };
};
/** Mira hacia abajo la placa, desde arriba. */
const above = (height: number, params: PartParams = {}) =>
  put('optics.thermometer', [0, height, 0], params, {
    transform: { rotation: quatFromEuler(0, 0, -Math.PI / 2) },
  });

describe('termómetro láser', () => {
  it('en frío marca la temperatura del laboratorio', async () => {
    const wall = put('primitive.box', [1, 0.5, 0], {}, { materialId: 'wood' });
    const gun = put('optics.thermometer', [0, 0.2, 0]);
    const { run, shown, game } = await play([gun, wall], [], false);
    run(1);
    expect(shown(gun)).toBeCloseTo(20, 1);
    expect(game.meterOf(gun.id)!.target).toBe(wall.name);
  });

  it('mide una placa encendida sin tocarla, y esta se enfría al desenchufarla', async () => {
    const { outlet, heater, cord } = hotplate({ power: 800 });
    const gun = above(0.9);
    const { game, world, run, shown } = await play([outlet, heater, gun], [cord]);
    run(20);
    const early = shown(gun);
    run(130);
    const hot = shown(gun);
    expect(early).toBeGreaterThan(30);
    expect(hot).toBeGreaterThan(early);
    // 800 W en 0,09 m²: lo que irradia y se lleva el aire a esa temperatura.
    expect(hot).toBeGreaterThan(200);
    expect(hot).toBeLessThan(400);
    game.sync({ ...world, connections: {} });
    run(60);
    expect(shown(gun)).toBeLessThan(hot * 0.8);
  }, 180_000);

  it('hace la media de un círculo: de lejos, la mancha de un láser parece más fría', async () => {
    const measure = async (away: number) => {
      const target = put('primitive.box', [1, 0.5, 0], { width: 0.3 }, { materialId: 'concrete' });
      const laser = put('optics.laser', [0, 0.2, 0], { power: 5 });
      // Al otro lado del rayo, apuntando a la misma mancha.
      const spot: Vec3 = [0.85, 0.2, 0];
      const turn = 0.5;
      const from: Vec3 = [
        spot[0] - Math.cos(turn) * away,
        spot[1],
        spot[2] + Math.sin(turn) * away,
      ];
      const gun = put(
        'optics.thermometer',
        from,
        {},
        {
          transform: { rotation: quatFromEuler(0, turn, 0) },
        },
      );
      const { run, game } = await play([target, laser, gun]);
      run(8);
      return game.meterOf(gun.id)!;
    };
    const [near, far] = [await measure(0.35), await measure(3)];
    expect(near.celsius!).toBeGreaterThan(60);
    expect(far.celsius!).toBeLessThan(near.celsius! - 25);
    expect(far.circle!).toBeGreaterThan(near.circle! * 5);
  });

  it('con metal brillante marca de menos, hasta poner su emisividad', async () => {
    const measure = async (emissivity: number) => {
      const { outlet, heater, cord } = hotplate();
      const cube = put(
        'primitive.box',
        [0, 0.151, 0],
        { width: 0.1, height: 0.1, depth: 0.1 },
        { materialId: 'copper' },
      );
      // A un lado de la varilla, para no medirla a ella.
      const eye = above(0.9, { emissivity });
      const gun = { ...eye, transform: { ...eye.transform, position: [0.033, 0.9, 0] as Vec3 } };
      const probe = put('chemistry.thermometer', [0, 0.38, 0], { probe: 1, response: 0.5 });
      const { run, shown } = await play([outlet, heater, cube, gun, probe], [cord]);
      run(60);
      return { gun: shown(gun), probe: shown(probe), real: emissivityOf(cube) };
    };
    const wrong = await measure(95);
    expect(wrong.probe).toBeGreaterThan(30);
    expect(wrong.gun - 20).toBeLessThan((wrong.probe - 20) / 3);
    const right = await measure(wrong.real * 100);
    expect(Math.abs(right.gun - right.probe)).toBeLessThan(2);
  });

  it('no ve a través del vidrio, aunque su láser lo cruce', async () => {
    const { outlet, heater, cord } = hotplate({ power: 800 });
    const pane = put(
      'primitive.box',
      [0, 0.5, 0],
      { width: 0.6, height: 0.02, depth: 0.6 },
      {
        materialId: 'glass',
      },
    );
    const gun = above(0.9);
    const { run, shown, game } = await play([outlet, heater, pane, gun], [cord]);
    run(60);
    expect(shown(gun)).toBeCloseTo(20, 0);
    expect(game.meterOf(gun.id)!.target).toBe(pane.name);
    expect(game.lightPaths[0]!.end).toBe(heater.id);
  });
});

describe('termómetro de sonda', () => {
  it('sigue al agua que se calienta, con retraso, y la gráfica guarda todo el proceso', async () => {
    const { outlet, heater, cord } = hotplate({ radius: 0.034, height: 0.02, power: 100 });
    const at = 0.01;
    const plate = { ...heater, transform: { ...heater.transform, position: [0, at, 0] as Vec3 } };
    const beaker = put('chemistry.beaker', [0, 0.062, 0], {
      radius: 0.03,
      height: 0.08,
      fill: 70,
    });
    const probe = put('chemistry.thermometer', [0, 0.092, 0], {
      height: 0.16,
      reach: 0.08,
      response: 4,
    });
    const { game, run, shown } = await play([outlet, plate, beaker, probe], [cord]);
    const water = () => game.mixtureOf(beaker)!.temperature;
    run(30);
    const rising = water();
    expect(rising).toBeGreaterThan(25);
    expect(shown(probe)).toBeLessThan(rising);
    expect(rising - shown(probe)).toBeLessThan(4);
    expect(game.meterOf(probe.id)!.target).toBe(beaker.name);
    run(170);
    const { log, max } = game.meterOf(probe.id)!;
    expect(max).toBeGreaterThan(shown(probe) - 0.01);
    expect(log.samples.length * log.every).toBeGreaterThan(198);
    expect(log.samples.length).toBeLessThanOrEqual(240);
    expect(log.samples[0]).toBeCloseTo(20, 0);
    game.clearMeters(probe.id);
    run(1);
    expect(game.meterOf(probe.id)!.log.samples.length).toBeLessThan(5);
  }, 180_000);

  it('en el aire marca el laboratorio; fuera de su escala, nada', async () => {
    const free = put('chemistry.thermometer', [2, 0.6, 0]);
    const { outlet, heater, cord } = hotplate();
    const [digital, couple] = [0, 1].map((probe) =>
      put('chemistry.thermometer', [0, 0.275, probe * 0.1], { probe, response: 0.5 }),
    ) as [EntityRecord, EntityRecord];
    const { game, run, shown } = await play([free, outlet, heater, digital, couple], [cord]);
    run(240);
    expect(shown(free)).toBeCloseTo(20, 1);
    expect(shown(couple)).toBeGreaterThan(320);
    expect(game.meterOf(digital.id)).toMatchObject({ celsius: null, problem: 'range' });
  }, 180_000);
});

it('un termómetro en la mano mide lo que se mira', async () => {
  const { outlet, heater, cord } = hotplate({ power: 800 });
  const { game, run } = await play([outlet, heater], [cord]);
  run(60);
  const type = 'optics.thermometer';
  const { meter, params } = getPart(type);
  const model = meter!(Object.fromEntries(params.map(({ key, default: value }) => [key, value])));
  game.aimMeter(model, [0, 1, 0], [0, -1, 0]);
  run(2);
  expect(game.handMeter!.celsius).toBeGreaterThan(100);
  game.aimMeter(null);
  expect(game.handMeter).toBeNull();
});
