import { afterEach, describe, expect, it } from 'vitest';
import { quatFromEuler, rotate, type Vec3 } from '@/core/math';
import { placePart } from '@/editor/mounting';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { getEntityMass } from '@/entities/mass';
import { createEntity } from '@/entities/registry';
import { PLACES } from '@/entities/simulation';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { GATE } from '@/game/level/road';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import type { PlayerIntent } from '@/game/player/Player';
import { createPetrolCar, loadOn } from '@/lessons/car';
import { EXHAUST } from '@/systems/engines/Rocket';
import { GameRuntime } from './GameRuntime';

const STILL: PlayerIntent = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
/** En la carretera, sin nada encima. */
const OUTSIDE: Vec3 = [GATE.x, 0, 1000];

let game: GameRuntime;
let world: WorldDocument;
const runtimes: GameRuntime[] = [];
afterEach(() => runtimes.splice(0).forEach((runtime) => runtime.dispose()));

async function setup(
  entities: EntityRecord[],
  links: ConnectionRecord[] = [],
  { controls = {}, simulation = createStarterWorld().simulation } = {},
) {
  world = {
    ...createStarterWorld(),
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(links.map((link) => [link.id, link])),
    running: [entities[0]!.id],
    controls,
    programs: {},
    simulation,
  };
  runtimes.push((game = await GameRuntime.create(createWorkshop(), world)));
}
const run = (seconds: number, intent: Partial<PlayerIntent> = {}) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, { ...STILL, ...intent });
};
/** Como al soltarlo ahí con el ratón. */
const standing = () =>
  placePart(
    createEntity('motor.rocket'),
    { target: null, point: OUTSIDE, normal: [0, 1, 0] },
    { yaw: 0, grid: null },
    [],
  ).entity;

describe('cohete', () => {
  it('de pie en el suelo despega recto, gana lo que dice la ecuación del cohete y se agota', async () => {
    const rocket = standing();
    expect(rocket.anchored).toBe(false);
    const airless = { ...createStarterWorld().simulation, air: 0 };
    await setup([rocket], [], { simulation: airless });
    run(2);
    const [full, burnt] = [getEntityMass(rocket) + 4, (2 * 1500) / EXHAUST];
    const ideal = EXHAUST * Math.log(full / (full - burnt)) - 9.81 * 2;
    expect(game.motionOf(rocket.id).speed / ideal).toBeCloseTo(1, 1);
    expect(game.rocketOf(rocket.id)!.left).toBeCloseTo(1 - burnt / 4, 2);
    run(4);
    expect(game.rocketOf(rocket.id)).toEqual({ left: 0, power: 0 });
    const { position, rotation } = game.poseOf(rocket.id)!;
    expect(rotate(rotation, [0, 1, 0])[1]).toBeGreaterThan(0.99);
    expect(position[1]).toBeGreaterThan(100);
  });

  it('sin aire pasa de los 1440 km/h', async () => {
    const rocket = standing();
    const airless = { ...createStarterWorld().simulation, air: 0 };
    await setup([rocket], [], { simulation: airless });
    run(5.4);
    const full = getEntityMass(rocket) + 4;
    const ideal = EXHAUST * Math.log(full / (full - 4)) - 9.81 * 5.4;
    expect(ideal).toBeGreaterThan(500);
    expect(game.motionOf(rocket.id).speed / ideal).toBeCloseTo(1, 1);
  });

  it('en la Luna también funciona, y al pararlo vuelve a su sitio', async () => {
    const rocket = standing();
    await setup([rocket], [], { simulation: PLACES.find(({ name }) => name === 'Luna')!.rules });
    run(2);
    expect(game.poseOf(rocket.id)!.position[1]).toBeGreaterThan(20);
    game.sync({ ...world, running: [] });
    run(0.1);
    expect(game.poseOf(rocket.id)).toEqual(rocket.transform);
  });

  it('al 5 % no puede con su peso; al 10 % sube cada vez más deprisa', async () => {
    const rocket = standing();
    const [, start] = rocket.transform.position;
    const height = () => game.poseOf(rocket.id)!.position[1] - start;
    await setup([rocket], [], { controls: { [rocket.id]: 5 } });
    run(5);
    expect(height()).toBeLessThan(0.05);
    const airless = { ...createStarterWorld().simulation, air: 0 };
    await setup([rocket], [], { controls: { [rocket.id]: 10 }, simulation: airless });
    const speeds = [0, 10, 10, 10].map((seconds) => {
      run(seconds);
      return game.motionOf(rocket.id).speed;
    });
    const gains = speeds.slice(1).map((speed, i) => speed - speeds[i]!);
    expect(gains[0]).toBeGreaterThan(20);
    expect(gains[1]).toBeGreaterThan(gains[0]! * 1.1);
    expect(gains[2]).toBeGreaterThan(gains[1]! * 1.1);
  });

  it('dos cohetes levantan una plataforma', async () => {
    const base = createEntity('primitive.box', {
      params: { width: 1.2, height: 0.06, depth: 0.6 },
      materialId: 'wood',
      transform: { position: [OUTSIDE[0], 1.2, OUTSIDE[2]] },
    });
    const rockets = [-0.4, 0.4].map((x) =>
      createEntity('motor.rocket', {
        transform: { position: [OUTSIDE[0] + x, 0.82, OUTSIDE[2]] },
      }),
    );
    const links = rockets.map(({ id }) => createConnection('weld', id, base.id));
    await setup([base, ...rockets], links);
    run(2);
    expect(game.poseOf(base.id)!.position[1]).toBeGreaterThan(15);
  });
});

describe('cohetes en el coche', () => {
  const withRockets = async (count: number) => {
    const { entities, connections, car } = createPetrolCar({
      position: [OUTSIDE[0], 0.451, OUTSIDE[2]],
      rotation: quatFromEuler(0, Math.PI, 0),
    });
    const loads = [-0.36, 0.36]
      .slice(0, count)
      .map((x) => loadOn(car, 'motor.rocket', {}, [x, 0, 0]));
    await setup(
      [...entities, ...loads.map(({ piece }) => piece)],
      [...connections, ...loads.map(({ link }) => link)],
    );
    return { car, rockets: loads.map(({ piece }) => piece) };
  };

  it('va tumbado hacia delante en la plataforma, sin meterse en el asiento', async () => {
    const { car, rockets } = await withRockets(1);
    const ahead = rotate(car.transform.rotation, [0, 0, -1]);
    rotate(rockets[0]!.transform.rotation, [0, 1, 0]).forEach((n, i) =>
      expect(n).toBeCloseTo(ahead[i]!),
    );
    const overlap = game.overlapOf(rockets, []);
    expect(overlap === null || overlap.id === null).toBe(true);
  });

  it('solo se encienden con la tecla, y corre mucho más sin volcar', async () => {
    const { car, rockets } = await withRockets(2);
    game.board(car.id);
    run(4, { forward: 1 });
    expect(game.rocketOf(rockets[0]!.id)).toEqual({ left: 1, power: 0 });
    const plain = game.vehicleOf(car.id)!.speed;
    await withRockets(2).then(({ car: other }) => {
      game.board(other.id);
      run(4, { forward: 1, rockets: true });
      const { speed, rockets: left } = game.vehicleOf(other.id)!;
      expect(speed).toBeGreaterThan(plain + 15);
      expect(left).toBeGreaterThan(0);
      expect(left).toBeLessThan(0.5);
      expect(rotate(game.poseOf(other.id)!.rotation, [0, 1, 0])[1]).toBeGreaterThan(0.97);
      expect(Math.abs(game.poseOf(other.id)!.position[0] - OUTSIDE[0])).toBeLessThan(1);
      game.leaveVehicle();
      run(0.1, { rockets: true });
      expect(game.rocketOf(Object.values(world.entities).at(-1)!.id)!.power).toBe(0);
    });
  });
});
