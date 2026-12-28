import { afterEach, describe, expect, it } from 'vitest';
import { quatFromEuler, type Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { colorOf } from '@/systems/chemistry/color';
import { GameRuntime } from './GameRuntime';

// Experimentos que proponen las fichas: si uno deja de salir como dice, hay que cambiar el texto.

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const part = (type: string, position: Vec3, options: EntityOptions = {}) =>
  createEntity(type, { anchored: true, ...options, transform: { position, ...options.transform } });
const line =
  (kind: 'wire' | 'cord' | 'pipe') =>
  (a: EntityRecord, from: string, b: EntityRecord, to: string): ConnectionRecord =>
    createConnection(kind, a.id, b.id, { terminals: [from, to] });
const [wire, cord, pipe] = [line('wire'), line('cord'), line('pipe')];

let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(entities: EntityRecord[], links: ConnectionRecord[] = []) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: entities.map(({ id }) => id),
    controls: {},
    programs: {},
  };
  const game = (runtime = await GameRuntime.create(createWorkshop(), world));
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, STILL);
  };
  return { game, world, run };
}

describe('experimentos de las fichas', () => {
  it('en una rampa, el cilindro rueda y el cubo se queda', async () => {
    const slope = Math.atan(0.5 / 1.5);
    const ramp = (x: number) => part('primitive.ramp', [x, 0.25, 0]);
    const free = { anchored: false, materialId: 'wood' } as const;
    const size = 0.15;
    // Apoyados en la pendiente, a media altura.
    const on = (x: number): Vec3 => [x, 0.25 + size / Math.cos(slope) + 0.002, 0];
    const roller = part('primitive.cylinder', on(0), {
      ...free,
      params: { radius: size, height: 0.5 },
      transform: { rotation: quatFromEuler(0, 0, Math.PI / 2) },
    });
    const cube = part('primitive.box', on(3), {
      ...free,
      params: { width: size * 2, height: size * 2, depth: size * 2 },
      transform: { rotation: quatFromEuler(slope, 0, 0) },
    });
    const { game, run } = await play([ramp(0), ramp(3), roller, cube]);
    run(3);
    expect(game.poseOf(roller.id)!.position[2]).toBeGreaterThan(0.7);
    expect(game.poseOf(cube.id)!.position[2]).toBeLessThan(0.05);
  });

  it('dos depósitos de distinta anchura quedan a la misma altura', async () => {
    const wide = part('fluid.tank', [0, 0.45, 0], { params: { fill: 80, radius: 0.4 } });
    const narrow = part('fluid.tank', [1.5, 0.45, 0], { params: { fill: 0, radius: 0.2 } });
    const { game, run } = await play([wide, narrow], [pipe(wide, 'abajo', narrow, 'abajo')]);
    run(60);
    expect(game.levelOf(narrow)).toBeCloseTo(game.levelOf(wide), 1);
    expect(game.levelOf(narrow)).toBeGreaterThan(0.5);
  });

  it.each([
    ['a', 'b', true],
    ['b', 'a', false],
  ])('la antirretorno, de %s a %s, deja pasar el agua: %s', async (entry, exit, passes) => {
    const full = part('fluid.tank', [0, 0.45, 0], { params: { fill: 80 } });
    const check = part('fluid.check', [0.9, 0.1, 0]);
    const empty = part('fluid.tank', [2, 0.45, 0], { params: { fill: 0 } });
    const links = [pipe(full, 'abajo', check, entry), pipe(check, exit, empty, 'abajo')];
    const { game, run } = await play([full, check, empty], links);
    run(60);
    if (passes) expect(game.levelOf(empty)).toBeCloseTo(game.levelOf(full), 1);
    else expect(game.levelOf(empty)).toBeLessThan(1e-6);
  });

  it('cuanto más arriba, menos agua mueve la bomba; sin presión bastante, nada', async () => {
    const flowTo = async (height: number, pressure: number) => {
      const low = part('fluid.tank', [0, 0.45, 0], { params: { fill: 100 } });
      const pump = part('fluid.pump', [1, 0.11, 0], { params: { pressure } });
      const high = part('fluid.tank', [2.5, height + 0.45, 0], { params: { fill: 0 } });
      const links = [pipe(low, 'abajo', pump, 'a'), pipe(pump, 'b', high, 'abajo')];
      const { game, run } = await play([low, pump, high], links);
      run(3);
      const { flow } = game.fluidOf(pump.id)!;
      game.dispose();
      runtime = null;
      return flow;
    };
    expect(await flowTo(3, 3)).toBeLessThan(await flowTo(1, 3));
    expect(await flowTo(3, 0.2)).toBeLessThan(1e-6);
  });

  it('un relé que se alimenta por su propio contacto recuerda la pulsación', async () => {
    const battery = part('electric.battery', [0, 0.2, 0]);
    const button = part('automation.button', [1, 0.1, 0]);
    const relay = part('electronic.relay', [2, 0.2, 0]);
    const links = [
      wire(battery, '+', button, 'a'),
      wire(button, 'b', relay, 'ca'),
      wire(relay, 'cb', battery, '-'),
      wire(battery, '+', relay, 'com'),
      wire(relay, 'no', button, 'b'),
    ];
    const { game, run } = await play([battery, button, relay], links);
    const coil = () => game.readingOf(relay.id)!.voltage;
    run(0.5);
    expect(coil()).toBeCloseTo(0, 3);
    game.press(button.id);
    run(0.5);
    game.press(null);
    run(0.5);
    expect(coil()).toBeGreaterThan(11);
  });

  it('el termostato mantiene el agua a 60 °C', async () => {
    const size = { radius: 0.03, height: 0.08, fill: 60 };
    const battery = part('electric.battery', [2, 0.2, 2]);
    const outlet = part('electric.outlet', [1, 1, 2]);
    const relay = part('electronic.relay', [2, 0.2, 3]);
    const heater = part('chemistry.heater', [0, 0.05, 0], { params: { power: 300 } });
    const beaker = part('chemistry.beaker', [0, 0.14, 0], { params: size });
    const probe = part('chemistry.thermostat', [0, 0.35, 0]);
    const links = [
      wire(battery, '+', probe, 'a'),
      wire(probe, 'b', relay, 'ca'),
      wire(relay, 'cb', battery, '-'),
      wire(outlet, '+', relay, 'com'),
      wire(relay, 'nc', heater, '+'),
      wire(heater, '-', outlet, '-'),
    ];
    const { game, run } = await play([battery, outlet, relay, heater, beaker, probe], links);
    run(120);
    for (let i = 0; i < 20; i++) {
      run(2);
      expect(Math.abs(game.mixtureOf(beaker)!.temperature - 60)).toBeLessThan(1.5);
    }
  }, 180_000);

  it('al evaporarse el agua, el cobre se ve más azul', async () => {
    const outlet = part('electric.outlet', [1, 1, 2]);
    const heater = part('chemistry.heater', [0, 0.01, 0], {
      params: { radius: 0.034, height: 0.02 },
    });
    const flask = part('chemistry.florence', [0, 0.066, 0], {
      params: { radius: 0.03, height: 0.092, neck: 0.009, substance: 5, concentration: 0.05 },
    });
    const { game, run } = await play([outlet, heater, flask], [cord(outlet, '+', heater, '+')]);
    const mixture = () => game.mixtureOf(flask)!;
    const [volume, [before]] = [mixture().volume, colorOf(mixture())];
    run(120);
    expect(mixture().temperature).toBeCloseTo(100, 1);
    expect(mixture().volume).toBeLessThan(volume * 0.6);
    // Menos rojo es más azul.
    expect(colorOf(mixture())[0]).toBeLessThan(before - 0.1);
  });
});
