import { afterEach, describe, expect, it } from 'vitest';
import { IDENTITY, rotate, type Vec3 } from '@/core/math';
import { createConnection } from '@/entities/connections';
import { boundsOf } from '@/core/geometry';
import { createEntity, getEntityShapes } from '@/entities/registry';
import { PLACES } from '@/entities/simulation';
import type { EntityRecord, PartParams } from '@/entities/types';
import { moveFragment } from '@/editor/fragment';
import { models } from '@/game/level/drones';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import type { PlayerIntent } from '@/game/player/Player';
import { GATE } from '@/game/level/road';
import type { FlightCommand } from '@/systems/flight/Autopilot';
import { GameRuntime } from './GameRuntime';

const STILL: PlayerIntent = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const NOTHING: FlightCommand = { forward: 0, side: 0, climb: 0, turn: 0 };
const AT: Vec3 = [GATE.x, 0, 400];
const EARTH = createStarterWorld().simulation;
const ARM = 0.3;

const runtimes: GameRuntime[] = [];
afterEach(() => runtimes.splice(0).forEach((runtime) => runtime.dispose()));

interface Options {
  count?: number;
  /** Todos giran hacia el mismo lado. */
  alike?: boolean;
  rules?: typeof EARTH;
  battery?: PartParams;
  cargo?: number;
}

/** Un dron con la forma de una estrella: un disco fino, con los rotores en el borde. */
async function drone({ count = 4, alike = false, rules = EARTH, battery, cargo }: Options = {}) {
  const base = createEntity('primitive.cylinder', {
    params: { radius: ARM + 0.03, height: 0.03 },
    materialId: 'foam',
    transform: { position: [AT[0], 0.016, AT[2]] },
  });
  const top = 0.031;
  const rotors = Array.from({ length: count }, (_, i) => {
    const angle = ((i + 0.5) / count) * 2 * Math.PI;
    return createEntity('motor.rotor', {
      params: { sense: alike ? 0 : i % 2 },
      transform: {
        position: [AT[0] + Math.sin(angle) * ARM, top + 0.0234, AT[2] - Math.cos(angle) * ARM],
      },
    });
  });
  const brain = createEntity('automation.autopilot', {
    transform: { position: [AT[0], top + 0.0165, AT[2] - 0.08] },
  });
  const pack = createEntity('electric.lipo', {
    params: battery,
    transform: { position: [AT[0], top + 0.0225, AT[2] + 0.05] },
  });
  const weights = cargo
    ? [
        createEntity('primitive.box', {
          params: { width: 0.1, height: 0.1, depth: 0.1 },
          materialId: 'wood',
          transform: { position: [AT[0] + cargo, top + 0.05, AT[2]] },
        }),
      ]
    : [];
  const pieces = [base, ...rotors, brain, pack, ...weights];
  const links = [
    ...pieces.slice(1).map(({ id }) => createConnection('weld', id, base.id)),
    ...['+', '-'].map((end) =>
      createConnection('wire', pack.id, brain.id, { terminals: [end, end] }),
    ),
  ];
  const world = {
    ...createStarterWorld(),
    entities: Object.fromEntries(pieces.map((piece) => [piece.id, piece])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: [base.id],
    controls: {} as Record<string, number>,
    programs: {},
    simulation: rules,
  };
  const game = await GameRuntime.create(createWorkshop(), world);
  runtimes.push(game);
  const fly = (seconds: number, command: Partial<FlightCommand> | null, each = () => {}) => {
    game.pilot(brain.id, command && { ...NOTHING, ...command });
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      game.advance(1 / 60, STILL);
      each();
    }
  };
  const reading = () => game.droneOf(brain.id)!;
  const place = () => game.poseOf(brain.id)!.position;
  const axis = (local: Vec3) => rotate(game.poseOf(brain.id)!.rotation, local);
  const set = (controls: Record<string, number>) => game.sync({ ...world, controls });
  return { game, brain, rotors, fly, reading, place, axis, set };
}

describe.each(models)('$name', ({ create }) => {
  const setup = async (extra: EntityRecord[] = []) => {
    const { entities, connections } = moveFragment(create(), {
      position: [AT[0], 0.002, AT[2]],
      rotation: IDENTITY,
    });
    const world = {
      ...createStarterWorld(),
      entities: Object.fromEntries([...entities, ...extra].map((piece) => [piece.id, piece])),
      connections: Object.fromEntries(connections.map((link) => [link.id, link])),
      running: [entities[0]!.id, ...extra.map(({ id }) => id)],
      controls: {} as Record<string, number>,
      programs: {},
      simulation: EARTH,
    };
    const game = await GameRuntime.create(createWorkshop(), world);
    runtimes.push(game);
    const brain = entities.find(({ type }) => type === 'automation.autopilot')!;
    expect(game.takeRemote(brain.id)).toBe(true);
    const run = (seconds: number, intent: Partial<PlayerIntent> = {}) => {
      for (let i = 0; i < Math.round(seconds * 60); i++)
        game.advance(1 / 60, { ...STILL, ...intent });
    };
    return { game, brain, entities, world, run, reading: () => game.droneOf(brain.id)! };
  };

  it('se pilota con el mando, mientras quien lo lleva no se mueve', async () => {
    const { game, run, reading } = await setup();
    run(0.5);
    expect(reading().strength).toBeGreaterThan(2);
    const eye = game.eye;
    run(3, { climb: 1, forward: 1 });
    expect(reading().altitude).toBeGreaterThan(5);
    expect(reading().speed).toBeGreaterThan(5);
    expect(Math.hypot(game.eye[0] - eye[0], game.eye[2] - eye[2])).toBeLessThan(0.01);
    game.releaseRemote();
    run(12);
    expect(reading().flying).toBe(false);
  });

  it('si lleva gancho, levanta una caja y la suelta', async () => {
    const hooked = create().entities.some(({ type }) => type === 'mechanics.hook');
    if (!hooked) return;
    // Entre las patas, justo debajo del gancho.
    const low = create().entities.find(({ type }) => type === 'mechanics.hook')!;
    const size = low.transform.position[1] + boundsOf(getEntityShapes(low)).min[1];
    const box = createEntity('primitive.box', {
      materialId: 'wood',
      params: { width: 0.2, height: size, depth: 0.2 },
      transform: { position: [AT[0], size / 2 + 0.001, AT[2]] },
    });
    const { game, entities, world, run } = await setup([box]);
    run(0.5);
    run(4, { climb: 1 });
    run(2);
    expect(game.poseOf(box.id)!.position[1]).toBeGreaterThan(4);
    const hook = entities.find(({ type }) => type === 'mechanics.hook')!;
    game.sync({ ...world, controls: { [hook.id]: 0 } });
    run(3);
    expect(game.poseOf(box.id)!.position[1]).toBeLessThan(0.5);
  });
});

describe('dron', () => {
  it('no despega solo; sube al pedírselo y al soltar se queda quieto', async () => {
    const { fly, reading, place, axis } = await drone();
    fly(1, null);
    expect(reading().flying).toBe(false);
    fly(3, { climb: 1 });
    expect(reading().altitude).toBeGreaterThan(5);
    fly(2, {});
    const from = place();
    fly(8, {}, () => expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.99));
    place().forEach((n, i) => expect(Math.abs(n - from[i]!)).toBeLessThan(0.15));
    expect(reading().speed).toBeLessThan(0.05);
  });

  it('va hacia donde se le pide, y al soltar frena', async () => {
    const { fly, reading, place } = await drone();
    fly(2, { climb: 1 });
    fly(2, {});
    for (const [command, side, sign] of [
      [{ forward: 1 }, 2, -1],
      [{ side: 1 }, 0, 1],
      [{ forward: -1 }, 2, 1],
      [{ side: -1 }, 0, -1],
    ] as const) {
      const from = place();
      const { altitude } = reading();
      fly(3, command);
      expect((place()[side]! - from[side]!) * sign).toBeGreaterThan(10);
      expect(Math.abs(place()[2 - side]! - from[2 - side]!)).toBeLessThan(1.5);
      fly(3, {});
      expect(reading().speed).toBeLessThan(0.3);
      expect(Math.abs(reading().altitude - altitude)).toBeLessThan(0.6);
    }
  });

  it('gira sin moverse del sitio, y después avanza hacia donde mira', async () => {
    const { fly, place, axis } = await drone();
    fly(2, { climb: 1 });
    fly(2, {});
    const from = place();
    fly(1.2, { turn: 1 });
    fly(2, {});
    // Miraba al norte (-Z); a la derecha queda el este (+X).
    const nose = axis([0, 0, -1]);
    expect(nose[0]).toBeGreaterThan(0.9);
    expect(Math.hypot(place()[0] - from[0], place()[2] - from[2])).toBeLessThan(0.5);
    const start = place();
    fly(2, { forward: 1 });
    const [x, , z] = place().map((n, i) => n - start[i]!) as unknown as Vec3;
    expect(Math.hypot(x, z)).toBeGreaterThan(5);
    expect((x * nose[0] + z * nose[2]) / Math.hypot(x, z)).toBeGreaterThan(0.99);
  });

  it('al soltar el mando se posa de pie y para los rotores', async () => {
    const { game, rotors, fly, reading, axis } = await drone();
    fly(3, { climb: 1 });
    fly(12, null);
    expect(reading().flying).toBe(false);
    expect(reading().altitude).toBeLessThan(0.2);
    expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.99);
    expect(game.bladesOf(rotors[0]!.id)!.spin).toBeLessThan(5);
  });

  it('si falla uno de cuatro, cae; con seis, aguanta', async () => {
    for (const [count, holds] of [
      [4, false],
      [6, true],
    ] as const) {
      const { rotors, fly, reading, axis, set } = await drone({ count });
      fly(5, { climb: 1 });
      const { altitude } = reading();
      expect(altitude).toBeGreaterThan(10);
      set({ [rotors[0]!.id]: 0 });
      fly(8, {});
      expect(reading().working).toBe(count - 1);
      if (holds) {
        expect(Math.abs(reading().altitude - altitude)).toBeLessThan(2);
        expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.9);
      } else expect(reading().altitude).toBeLessThan(1);
    }
  });

  it('si todos giran hacia el mismo lado, sube dando vueltas', async () => {
    const turns = async (alike: boolean) => {
      const { game, brain, fly, reading } = await drone({ alike });
      fly(4, { climb: 1 });
      expect(reading().altitude).toBeGreaterThan(2);
      return game.motionOf(brain.id).spin;
    };
    expect(await turns(false)).toBeLessThan(0.2);
    expect(await turns(true)).toBeGreaterThan(2);
  });

  it('con una carga a un lado, los de ese lado empujan más y sigue nivelado', async () => {
    const { game, rotors, fly, axis } = await drone({ cargo: 0.12 });
    fly(3, { climb: 1 });
    fly(3, {});
    expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.99);
    const [right, , , left] = rotors.map(({ id }) => game.bladesOf(id)!.spin);
    expect(right!).toBeGreaterThan(left! * 1.1);
  });

  it('aguanta en su sitio con viento', async () => {
    const { fly, place } = await drone({ rules: { ...EARTH, wind: 6 } });
    fly(3, { climb: 1 });
    fly(8, {});
    const from = place();
    fly(5, {});
    expect(Math.hypot(place()[0] - from[0], place()[2] - from[2])).toBeLessThan(0.5);
  });

  it('gasta batería, y con una de poca tensión no despega', async () => {
    const good = await drone();
    good.fly(3, { climb: 1 });
    good.fly(10, {});
    const { watts, charge, strength } = good.reading();
    expect(watts).toBeGreaterThan(100);
    expect(watts).toBeLessThan(500);
    expect(charge).toBeLessThan(1);
    expect(strength).toBeGreaterThan(1.8);
    // Lo que falta es lo que ha gastado.
    const minutes = (22.2 * 5 * 60) / watts;
    expect(minutes).toBeGreaterThan(10);
    expect(minutes).toBeLessThan(45);

    const weak = await drone({ battery: { voltage: 7.4 } });
    weak.fly(3, { climb: 1 });
    expect(weak.reading().altitude).toBeLessThan(0.3);
  });

  it('con demasiada tensión la controladora se quema', async () => {
    const { game, brain, fly } = await drone({ battery: { voltage: 60 } });
    fly(2, { climb: 1 });
    expect(game.readingOf(brain.id)!.broken).toBe(true);
  });

  it('en la Luna no hay aire que empujar', async () => {
    const rules = PLACES.find(({ name }) => name === 'Luna')!.rules;
    const { fly, reading } = await drone({ rules });
    fly(3, { climb: 1 });
    expect(reading().altitude).toBeLessThan(0.3);
  });

  it('en manual se inclina más, no frena solo y no guarda la altura', async () => {
    const { brain, fly, reading, axis, set } = await drone();
    fly(4, { climb: 1 });
    fly(2, {});
    set({ [brain.id]: 1 });
    fly(3, { forward: 1 });
    expect(axis([0, 1, 0])[1]).toBeLessThan(0.93);
    fly(1, {});
    expect(reading().speed).toBeGreaterThan(3);
    expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.98);
  });
});
