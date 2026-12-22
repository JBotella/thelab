import { afterEach, describe, expect, it } from 'vitest';
import { quatFromEuler, type Vec3 } from '@/core/math';
import { createConnection, type CableKind, type ConnectionRecord } from '@/entities/connections';
import { IDLE_RULE, type Program } from '@/entities/program';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from './GameRuntime';

const workshop = createWorkshop();
const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const EAST = quatFromEuler(0, 0, -Math.PI / 2);

const part = (type: string, position: Vec3, params: PartParams = {}, rotation = EAST) =>
  createEntity(type, { params, anchored: true, transform: { position, rotation } });
const cable = (
  a: EntityRecord,
  from: string,
  b: EntityRecord,
  to: string,
  kind: CableKind = 'wire',
): ConnectionRecord => createConnection(kind, a.id, b.id, { terminals: [from, to] });

let runtime: GameRuntime | null = null;
afterEach(() => {
  runtime?.dispose();
  runtime = null;
});

async function play(
  entities: EntityRecord[],
  links: ConnectionRecord[],
  programs: WorldDocument['programs'] = {},
) {
  const world: WorldDocument = {
    ...createStarterWorld(),
    // Sin sol: el que entra por los lucernarios también lo nota un sensor de luz.
    simulation: { gravity: [0, -9.81, 0], sun: 0 },
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: [entities[0]!.id],
    controls: {},
    programs,
  };
  const game = (runtime = await GameRuntime.create(workshop, world));
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) game.advance(1 / 60, STILL);
  };
  const lit = (bulb: EntityRecord) => game.brightnessOf(bulb) > 0.5;
  return { game, world, run, lit };
}

/** Batería, contacto y bombilla en serie. */
function alarm(contact: EntityRecord) {
  const battery = part('electric.battery', [0, 1, 3]);
  const bulb = part('electric.bulb', [0, 1, 4]);
  const links = [
    cable(battery, '+', contact, 'a'),
    cable(contact, 'b', bulb, 'a'),
    cable(bulb, 'b', battery, '-'),
  ];
  return { battery, bulb, links };
}

describe('automatización', () => {
  it('un sensor de presencia nota una pieza, y deja de notarla al quitarla', async () => {
    const sensor = part('automation.presence', [-2, 1, 0], { range: 2 });
    const { battery, bulb, links } = alarm(sensor);
    const block = part('primitive.box', [-0.5, 1, 0]);
    const { game, world, run, lit } = await play([battery, sensor, bulb, block], links);
    run(0.2);
    expect(lit(bulb)).toBe(true);
    const beam = game.beamOf(sensor)!;
    expect(beam.cut).toBe(true);
    expect(beam.length).toBeLessThan(1.5);
    const { [block.id]: _removed, ...entities } = world.entities;
    expect(_removed).toBe(block);
    game.sync({ ...world, entities });
    run(0.2);
    expect(lit(bulb)).toBe(false);
    expect(game.beamOf(sensor)).toMatchObject({ length: 2, cut: false });
  });

  it('un sensor de presencia nota al jugador', async () => {
    const [x, , z] = workshop.spawn.position;
    const sensor = part('automation.presence', [x - 1.5, 1, z], { range: 3 });
    const { battery, bulb, links } = alarm(sensor);
    const { run, lit } = await play([battery, sensor, bulb], links);
    run(0.2);
    expect(lit(bulb)).toBe(true);
  });

  it('un sensor de luz nota una bombilla, salvo que algo le haga sombra', async () => {
    const sensor = part('automation.light', [-2, 1, 0], { threshold: 0.3 });
    const { battery, bulb, links } = alarm(sensor);
    const source = part('electric.battery', [-1, 1, -2]);
    const lamp = part('electric.bulb', [-0.8, 1, 0]);
    const feed = cable(source, '+', lamp, 'a', 'cord');
    const { game, world, run, lit } = await play(
      [battery, sensor, bulb, source, lamp],
      [...links, feed],
    );
    run(0.2);
    expect(lit(bulb)).toBe(false);
    game.sync({ ...world, running: [battery.id, source.id] });
    run(0.2);
    expect(lit(bulb)).toBe(true);
    const wall = part('primitive.box', [-1.4, 1, 0], { width: 0.1, height: 0.5, depth: 0.5 });
    game.sync({
      ...world,
      running: [battery.id, source.id],
      entities: { ...world.entities, [wall.id]: wall },
    });
    run(0.2);
    expect(lit(bulb)).toBe(false);
  });

  /** E1 con un pulsador, y una bombilla en S1. */
  function machine() {
    const battery = part('electric.battery', [0, 1, 3]);
    const button = part('automation.button', [0, 1, 4]);
    const chip = part('automation.controller', [0, 1, 5]);
    const bulb = part('electric.bulb', [0, 1, 6]);
    const links = [
      cable(battery, '+', chip, '+'),
      cable(battery, '-', chip, '-'),
      cable(battery, '+', button, 'a'),
      cable(button, 'b', chip, 'E1'),
      cable(chip, 'S1', bulb, 'a'),
      cable(bulb, 'b', battery, '-'),
    ];
    return { battery, button, chip, bulb, links };
  }

  it('el microcontrolador, recién puesto, repite cada entrada en su salida', async () => {
    const { battery, button, chip, bulb, links } = machine();
    const { game, run, lit } = await play([battery, button, chip, bulb], links);
    run(0.2);
    expect(lit(bulb)).toBe(false);
    game.press(button.id);
    run(0.2);
    expect(lit(bulb)).toBe(true);
    expect(game.readingOf(chip.id)!.signals).toEqual([
      ...[true, false, false, false],
      ...[true, false, false, false],
    ]);
    game.press(null);
    run(0.2);
    expect(lit(bulb)).toBe(false);
  });

  it('un programa se cambia en marcha, sin rehacer el mecanismo', async () => {
    const { battery, button, chip, bulb, links } = machine();
    const { game, world, run, lit } = await play([battery, button, chip, bulb], links);
    const program: Program = [
      { ...IDLE_RULE, mode: 'toggle', conditions: [{ signal: 'E1', on: true }] },
    ];
    game.sync({ ...world, programs: { [chip.id]: program } });
    const click = () => {
      game.press(button.id);
      run(0.2);
      game.press(null);
      run(0.2);
    };
    click();
    expect(lit(bulb)).toBe(true);
    click();
    expect(lit(bulb)).toBe(false);
  });

  it('el mando de la persiana la abre con corriente y deja usarla a mano', async () => {
    const battery = part('electric.battery', [0, 1, 3]);
    const receiver = part('automation.receiver', [0, 1, 4]);
    const { game, world, run } = await play(
      [battery, receiver],
      [cable(battery, '+', receiver, 'a', 'cord')],
    );
    run(0.2);
    expect(game.door.open).toBe(true);
    game.door.setOpen(false);
    run(0.2);
    expect(game.door.open).toBe(false);
    game.door.setOpen(true);
    game.sync({ ...world, running: [] });
    run(0.2);
    expect(game.door.open).toBe(false);
  });
});
