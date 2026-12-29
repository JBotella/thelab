import { afterEach, describe, expect, it } from 'vitest';
import { add, compose, IDENTITY, multiply, quatFromEuler, rotate, type Vec3 } from '@/core/math';
import { placePart } from '@/editor/mounting';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { getEntityMass } from '@/entities/mass';
import { createEntity } from '@/entities/registry';
import { PLACES } from '@/entities/simulation';
import type { EntityRecord, PartParams } from '@/entities/types';
import { GATE } from '@/game/level/road';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import type { PlayerIntent } from '@/game/player/Player';
import { loadOn } from '@/lessons/car';
import { GameRuntime } from './GameRuntime';

const STILL: PlayerIntent = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const OUTSIDE: Vec3 = [GATE.x, 0, 400];
const EARTH = createStarterWorld().simulation;

let game: GameRuntime;
const runtimes: GameRuntime[] = [];
afterEach(() => runtimes.splice(0).forEach((runtime) => runtime.dispose()));

async function setup(
  entities: EntityRecord[],
  links: ConnectionRecord[] = [],
  controls: Record<string, number> = {},
  simulation = EARTH,
) {
  const world = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: [entities[0]!.id],
    controls,
    programs: {},
    simulation,
  };
  runtimes.push((game = await GameRuntime.create(createWorkshop(), world)));
  return world;
}
const run = (seconds: number, intent: Partial<PlayerIntent> = {}, each = () => {}) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    game.advance(1 / 60, { ...STILL, ...intent });
    each();
  }
};

/** Un coche con lo que se le ponga, como al soltarlo con el ratón. Mira hacia el sur. */
async function plane(types: readonly string[], params: PartParams = {}, height = 0.451) {
  const car = createEntity('vehicle.kart', {
    transform: {
      position: [OUTSIDE[0], height, OUTSIDE[2]],
      rotation: quatFromEuler(0, Math.PI, 0),
    },
  });
  const loads = types.map((type) => loadOn(car, type, { params }));
  const world = await setup(
    [car, ...loads.map(({ piece }) => piece)],
    loads.map(({ link }) => link),
  );
  game.board(car.id);
  const reading = () => game.vehicleOf(car.id)!;
  const axis = (local: Vec3) => rotate(game.poseOf(car.id)!.rotation, local);
  return { car, world, reading, axis, place: () => game.poseOf(car.id)!.position };
}
const AIRPLANE = ['motor.propeller', 'mechanics.wing'];

describe('coche con alas y hélice', () => {
  it('cada cosa va en su sitio, sin pisarse', async () => {
    const { world, car } = await plane(AIRPLANE);
    const [, propeller, wing] = Object.values(world.entities) as EntityRecord[];
    expect(game.overlapOf([propeller!, wing!], [])?.id ?? null).toBeNull();
    const at = compose(
      { position: [0, 0, 0], rotation: quatFromEuler(0, -Math.PI, 0) },
      {
        position: wing!.transform.position.map((n, i) => n - car.transform.position[i]!) as never,
        rotation: IDENTITY,
      },
    ).position;
    expect(at[0]).toBeCloseTo(0, 3);
    expect(at[2]).toBeCloseTo(0.22, 2);
  });

  it('despega solo al coger velocidad, y sin tocar nada mantiene la altura', async () => {
    const { reading, axis } = await plane(AIRPLANE);
    let from = 0;
    run(25, { forward: 1 }, () => {
      if (reading().grounded === 0 && !from) from = reading().speed * 3.6;
      expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.8);
    });
    expect(from).toBeGreaterThan(60);
    expect(from).toBeLessThan(120);
    const { altitude } = reading().flight!;
    expect(altitude).toBeGreaterThan(3);
    run(10, { forward: 1 });
    expect(Math.abs(reading().flight!.altitude - altitude)).toBeLessThan(6);
    expect(reading().flight!.stalled).toBe(false);
  });

  it('con menos ala necesita ir más deprisa para despegar', async () => {
    const speeds: number[] = [];
    for (const span of [8, 6]) {
      const { reading } = await plane(AIRPLANE, { span });
      let from = 0;
      run(30, { forward: 1 }, () => {
        if (reading().grounded === 0 && !from) from = reading().speed;
      });
      speeds.push(from);
    }
    expect(speeds[1]).toBeGreaterThan(speeds[0]! * 1.05);
  });

  it('sube, baja y gira hacia donde se le pide, sin volcar', async () => {
    const { reading, axis } = await plane(AIRPLANE);
    run(20, { forward: 1 });
    const low = reading().flight!.altitude;
    run(4, { forward: 1, jump: true });
    const high = reading().flight!.altitude;
    expect(high).toBeGreaterThan(low + 8);
    run(3, { forward: 1 });
    const top = reading().flight!.altitude;
    run(2, { forward: 1, dive: true });
    expect(reading().flight!.altitude).toBeLessThan(top - 5);
    run(3, { forward: 1, jump: true });
    run(3, { forward: 1 });
    for (const strafe of [1, -1]) {
      const before = axis([0, 0, -1]);
      run(3, { forward: 1, strafe }, () => expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.5));
      const after = axis([0, 0, -1]);
      // Visto desde arriba, a la derecha es negativo.
      const turned = before[2] * after[0] - before[0] * after[2];
      expect(Math.sign(turned)).toBe(-strafe);
      expect(Math.abs(turned)).toBeGreaterThan(0.4);
      run(4, { forward: 1 });
      expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.95);
    }
  });

  it('si se levanta demasiado el morro sin motor, entra en pérdida; al soltarlo se recupera', async () => {
    const { reading } = await plane(AIRPLANE);
    run(20, { forward: 1 });
    run(5, { forward: 1, jump: true });
    for (let i = 0; i < 100 && !reading().flight!.stalled; i++) {
      run(0.1, { forward: -1, jump: true });
    }
    expect(reading().flight!.stalled).toBe(true);
    run(1, { forward: 1, jump: true });
    expect(reading().flight!.climb).toBeLessThan(0);
    run(5, { forward: 1 });
    expect(reading().flight!.stalled).toBe(false);
    expect(reading().flight!.altitude).toBeGreaterThan(10);
  });

  it('sin motor planea y se posa de pie', async () => {
    const { reading, axis } = await plane(AIRPLANE);
    run(20, { forward: 1 });
    run(40, { forward: -1 });
    expect(reading().grounded).toBe(4);
    expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.97);
  });

  it('con cohetes en vez de hélice también vuela', async () => {
    const { reading } = await plane(['mechanics.wing', 'motor.rocket'], {
      thrust: 2500,
      propellant: 12,
    });
    run(8, { rockets: true });
    expect(reading().flight!.altitude).toBeGreaterThan(3);
  });

  it('en la Luna no hay aire: ni arde la gasolina ni sostienen las alas', async () => {
    const { car, world, reading } = await plane(AIRPLANE);
    const luna = PLACES.find(({ name }) => name === 'Luna')!.rules;
    game.sync({ ...world, simulation: luna });
    run(5, { forward: 1 });
    expect(Math.abs(reading().speed)).toBeLessThan(0.2);
    expect(game.poseOf(car.id)!.position[1]).toBeLessThan(0.6);
  });
});

describe('motor de hélice', () => {
  const upright = (count: number, params: PartParams[] = [], height = 0.6) => {
    const place = (x: number): Vec3 => [OUTSIDE[0] + x, height, OUTSIDE[2]];
    const base = createEntity('primitive.box', {
      params: { width: 3.6, height: 0.05, depth: 0.4 },
      materialId: 'wood',
      transform: { position: place(0) },
    });
    const motors = Array.from({ length: count }, (_, i) =>
      createEntity('motor.propeller', {
        params: params[i],
        transform: {
          // El eje de la hélice, sobre el centro de la tabla; de dos, uno a cada lado.
          position: add(place(count === 1 ? 0 : (i - 0.5) * 2), [0, 0, count === 1 ? -0.46 : 0]),
          rotation: multiply(quatFromEuler(0, i * Math.PI, 0), quatFromEuler(Math.PI / 2, 0, 0)),
        },
      }),
    );
    return { base, motors, links: motors.map(({ id }) => createConnection('weld', id, base.id)) };
  };

  it('con dos que giran igual sube, y da vueltas al revés que las hélices', async () => {
    const { base, motors, links } = upright(2);
    await setup([base, ...motors], links);
    run(0.8);
    // A derechas vistas desde abajo: la tabla, a izquierdas.
    expect(rotate(game.poseOf(base.id)!.rotation, [1, 0, 0])[2]).toBeGreaterThan(0.02);
    run(1.2);
    expect(game.poseOf(base.id)!.position[1]).toBeGreaterThan(3);
    expect(game.motionOf(base.id).spin).toBeGreaterThan(1);
  });

  it('con dos que giran al contrario, sube sin dar vueltas', async () => {
    // Desde el aire: al rozar el suelo antes de coger fuerza, se llevaría un giro que no es suyo.
    const { base, motors, links } = upright(2, [{ sense: 0 }, { sense: 1 }], 3);
    await setup([base, ...motors], links);
    run(2);
    expect(game.poseOf(base.id)!.position[1]).toBeGreaterThan(6);
    expect(game.motionOf(base.id).spin).toBeLessThan(0.02);
  });

  it('gasta gasolina, y sin ella se para', async () => {
    const motor = { ...createEntity('motor.propeller', { params: { tank: 0.02, fuel: 0.02 } }) };
    await setup([
      {
        ...motor,
        anchored: true,
        transform: { position: [OUTSIDE[0], 2, 400], rotation: IDENTITY },
      },
    ]);
    run(1);
    expect(game.engineOf(motor.id)!.speed).toBeGreaterThan(200);
    run(20);
    expect(game.fuelOf(motor)).toMatchObject({ litres: 0 });
    expect(game.engineOf(motor.id)!.speed).toBeLessThan(40);
  });
});

describe('paracaídas', () => {
  const falling = async (controls: (id: string) => Record<string, number>, radius = 5) => {
    const pack = createEntity('mechanics.parachute', { params: { canopy: radius } });
    const load = createEntity('primitive.box', {
      params: { width: 0.5, height: 0.5, depth: 0.5 },
      materialId: 'wood',
      transform: { position: [OUTSIDE[0], 150, OUTSIDE[2]] },
    });
    const { entity, connection } = placePart(
      pack,
      { target: load, point: [OUTSIDE[0], 150.25, OUTSIDE[2]], normal: [0, 1, 0] },
      { yaw: 0, grid: null },
      [load],
    );
    await setup([load, entity], [connection!], controls(entity.id));
    return { load, pack: entity, mass: getEntityMass(load) + getEntityMass(entity) };
  };

  it('se abre solo al caer, y baja a la velocidad que dice la fórmula', async () => {
    const { load, pack, mass } = await falling(() => ({}), 2);
    run(0.3);
    expect(game.parachuteOf(pack.id)!.inflation).toBe(0);
    run(8);
    expect(game.parachuteOf(pack.id)!.inflation).toBe(1);
    const terminal = Math.sqrt((2 * mass * 9.81) / (1.2 * 1.5 * Math.PI * 2 ** 2));
    expect(game.motionOf(load.id).speed / terminal).toBeCloseTo(1, 1);
  });

  it('con el doble de radio baja a la mitad de velocidad', async () => {
    const speeds: number[] = [];
    for (const radius of [2, 4]) {
      const { load } = await falling(() => ({}), radius);
      run(8);
      speeds.push(game.motionOf(load.id).speed);
    }
    expect(speeds[0]! / speeds[1]!).toBeCloseTo(2, 1);
  });

  it('en el coche lo abre quien conduce, y llega al suelo de pie', async () => {
    const { car, world, axis, reading } = await plane(['mechanics.parachute'], {}, 120);
    const [, pack] = Object.values(world.entities) as EntityRecord[];
    run(1.5);
    expect(game.parachuteOf(pack!.id)!.inflation).toBe(0);
    game.sync({ ...world, controls: { [pack!.id]: 1 } });
    run(6);
    const { speed } = game.motionOf(car.id);
    expect(speed).toBeGreaterThan(3);
    expect(speed).toBeLessThan(9);
    run(20);
    expect(reading().grounded).toBe(4);
    expect(axis([0, 1, 0])[1]).toBeGreaterThan(0.97);
  });
});
