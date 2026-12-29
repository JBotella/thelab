import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { boundsOf } from '@/core/geometry';
import { getEntityMass } from '@/entities/mass';
import { quatFromEuler, rotate, type Quat, type Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord } from '@/entities/connections';
import { loadOn } from '@/lessons/car';
import { createEntity, getEntityShapes } from '@/entities/registry';
import { PLACES } from '@/entities/simulation';
import type { EntityRecord, PartParams, WorldDocument } from '@/entities/types';
import { COURSE, GATE, JUMP, ROAD } from '@/game/level/road';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import type { PlayerIntent } from '@/game/player/Player';
import { createHistory } from '@/editor/history';
import {
  parkVehicle,
  removeConnection,
  select,
  setTool,
  toggleRunning,
  undo,
} from '@/state/editorActions';
import { setCarFinder } from '@/state/parking';
import { setRoom } from '@/state/solidRoom';
import { useWorldStore } from '@/state/worldStore';
import { GameRuntime } from './GameRuntime';

const STILL: PlayerIntent = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
const FACING_WALL = quatFromEuler(0, Math.PI, 0);
/** Donde empieza la pista del patio. */
const START: Vec3 = [-13, 0.451, 12.4];

type Cargo = (car: EntityRecord) => [EntityRecord, ConnectionRecord][];

const petrol =
  (params: PartParams = {}): Cargo =>
  (piece) => {
    const { piece: engine, link } = loadOn(piece, 'motor.combustion', { params });
    return [[engine, link]];
  };
/** Motor y batería, uno al lado de otro, con sus dos cables. */
const electric =
  (wired = true): Cargo =>
  (piece) => {
    const motor = loadOn(piece, 'motor.traction', {}, [-0.2, 0, 0]);
    const pack = loadOn(piece, 'electric.pack', {}, [0.17, 0, 0]);
    const wires = ['+', '-'].map((end) =>
      createConnection('wire', pack.piece.id, motor.piece.id, { terminals: [end, end] }),
    );
    return [
      [motor.piece, motor.link],
      [pack.piece, pack.link],
      ...(wired ? wires.map((wire) => [pack.piece, wire] as [EntityRecord, ConnectionRecord]) : []),
    ];
  };
const fuelLeft = () => {
  const engine = Object.values(world.entities).find(({ type }) => type === 'motor.combustion')!;
  return game.engineOf(engine.id)!;
};

let game: GameRuntime;
const runtimes: GameRuntime[] = [];
let car: EntityRecord;
let world: WorldDocument;

async function setup(
  {
    at = START,
    rotation = FACING_WALL,
    params = {} as PartParams,
    turned = [0, 0, 0] as Vec3,
    motor = petrol(),
  } = {},
  cargo: Cargo = () => [],
  simulation = createStarterWorld().simulation,
) {
  const tilt = turned.some(Boolean) ? quatFromEuler(...turned) : rotation;
  car = createEntity('vehicle.kart', { params, transform: { position: at, rotation: tilt } });
  const load = [...motor(car), ...cargo(car)];
  world = {
    ...createStarterWorld(),
    entities: Object.fromEntries([car, ...load.map(([piece]) => piece)].map((e) => [e.id, e])),
    connections: Object.fromEntries(load.map(([, link]) => [link.id, link])),
    running: [car.id],
    controls: {},
    programs: {},
    simulation,
  };
  runtimes.push((game = await GameRuntime.create(createWorkshop(), world)));
}
function run(seconds: number, intent: Partial<PlayerIntent> = {}, each = () => {}) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    game.advance(1 / 60, { ...STILL, ...intent });
    each();
  }
}
const place = () => game.poseOf(car.id)!.position;
const speed = () => game.vehicleOf(car.id)!.speed;
const upright = () => rotate(game.poseOf(car.id)!.rotation, [0, 1, 0])[1];

beforeEach(() => setup());
afterEach(() => {
  setCarFinder(null);
  setRoom(null);
  runtimes.splice(0).forEach((runtime) => runtime.dispose());
});

it('pesa como uno de verdad y, quieto, se queda donde estaba', () => {
  expect(getEntityMass(car)).toBeGreaterThan(150);
  expect(getEntityMass(car)).toBeLessThan(450);
  expect(boundsOf(getEntityShapes(car)).min[1]).toBeCloseTo(-0.451, 3);
  run(3);
  place().forEach((n, i) => expect(Math.abs(n - START[i]!)).toBeLessThan(0.02));
  expect(game.vehicleOf(car.id)!.grounded).toBe(4);
  // Aparcado no gasta.
  expect(fuelLeft().fuel).toBe(1);
});

it('acelera recto por la pista, frena y va marcha atrás', () => {
  expect(game.board(car.id)).toBe(true);
  expect(game.eye[1]).toBeGreaterThan(0.8);
  run(3, { forward: 1 });
  const fast = speed();
  expect(fast).toBeGreaterThan(4);
  expect(Math.abs(place()[0] + 13)).toBeLessThan(0.1);
  expect(game.eye[2]).toBeCloseTo(place()[2], 0);
  const from = place()[2];
  run(1.6, { jump: true });
  expect(Math.abs(speed())).toBeLessThan(0.1);
  // Con goma sobre hormigón, v² / 2µg y poco más.
  const ideal = fast ** 2 / (2 * 0.9 * 9.81);
  expect(place()[2] - from).toBeGreaterThan(ideal * 0.9);
  expect(place()[2] - from).toBeLessThan(ideal * 1.5);
  run(2, { forward: -1 });
  expect(speed()).toBeLessThan(-0.8);
  expect(upright()).toBeGreaterThan(0.99);
});

/** Una recta de 2 km por encima de todo, para correr sin chocar. */
const road = createEntity('primitive.box', {
  anchored: true,
  params: { width: 60, height: 1, depth: 2000 },
  transform: { position: [0, 29.5, 0] },
});
const onRoad = async (motor: Cargo) => {
  await setup({ at: [0, 30.451, -900], motor });
  game.sync({ ...world, entities: { ...world.entities, [road.id]: road }, running: [] });
  world = { ...world, entities: { ...world.entities, [road.id]: road } };
  game.sync(world);
  game.board(car.id);
};

it('corre lo que le deje su motor: con más potencia, más', async () => {
  const kmh: number[] = [];
  for (const torque of [500, 2000]) {
    await onRoad(petrol({ torque }));
    run(12, { forward: 1 }, () => expect(upright()).toBeGreaterThan(0.95));
    kmh.push(speed() * 3.6);
  }
  expect(kmh[0]).toBeGreaterThan(55);
  expect(kmh[1]).toBeGreaterThan(kmh[0]! * 1.3);
  expect(upright()).toBeGreaterThan(0.99);
  // Y a esa velocidad frena hasta pararse.
  run(8, { jump: true });
  expect(Math.abs(speed())).toBeLessThan(0.1);
});

it('gira hacia el lado que se le pide, sin volcar', async () => {
  const across: number[] = [];
  for (const strafe of [-1, 1]) {
    await setup({ at: [4, 0.451, 13] });
    game.board(car.id);
    run(1.5, { forward: 1 });
    let lowest = 1;
    run(1.5, { forward: 1, strafe }, () => (lowest = Math.min(lowest, upright())));
    expect(lowest).toBeGreaterThan(0.95);
    across.push(place()[0] - 4);
  }
  // Mirando hacia el fondo del patio, la izquierda es +X.
  expect(across[0]).toBeGreaterThan(0.8);
  expect(across[1]).toBeCloseTo(-across[0]!, 0);
});

it('aparcado en una rampa no se escurre, y la sube', async () => {
  // La rampa suave del patio: 1,2 m en 5.
  const slope = Math.atan2(1.2, 5);
  const middle: Vec3 = [14, 0.6 + 0.5, 28];
  await setup({ at: middle, turned: [-slope, Math.PI, 0] });
  run(1);
  const [, , before] = place();
  run(4);
  expect(Math.abs(place()[2] - before)).toBeLessThan(0.02);

  await setup({ at: [14, 0.451, 22] });
  game.board(car.id);
  run(4.5, { forward: 1 }, () => expect(upright()).toBeGreaterThan(0.5));
  // A fondo salta desde arriba, y cae de pie.
  expect(place()[2]).toBeGreaterThan(30);
});

/** Un cubo de acero soldado detrás del asiento, como en la ficha. */
const steelCube = (piece: EntityRecord): [EntityRecord, ConnectionRecord][] => {
  const { position, rotation } = piece.transform;
  const behind = rotate(rotation as Quat, [0, 0.3, 0.6]);
  const cube = createEntity('primitive.box', {
    materialId: 'steel',
    params: { width: 0.3, height: 0.3, depth: 0.3 },
    transform: { position: position.map((n, i) => n + behind[i]!) as unknown as Vec3 },
  });
  return [[cube, createConnection('weld', cube.id, piece.id)]];
};

it('con carga tarda más y gasta más en llegar a la misma velocidad', async () => {
  const sprint = () => {
    game.board(car.id);
    let time = 0;
    while (speed() * 3.6 < 25 && time < 12) {
      run(1 / 60, { forward: 1 });
      time += 1 / 60;
    }
    return { time, used: game.vehicleOf(car.id)!.used };
  };
  const light = sprint();
  expect(light.time).toBeLessThan(6);
  expect(1 - fuelLeft().fuel).toBeCloseTo(light.used, 4);
  await setup({}, steelCube);
  const heavy = sprint();
  expect(heavy.time).toBeGreaterThan(light.time * 1.25);
  expect(heavy.used).toBeGreaterThan(light.used * 1.25);
});

describe('las rpm las manda el acelerador', () => {
  const rpm = () => (fuelLeft().speed * 60) / (2 * Math.PI);

  it.each([500, 3000, 10_000])(
    'a fondo llega a las %i que se le pongan, y al soltar baja',
    async (top) => {
      await setup({ at: [GATE.x, START[1], 400], motor: petrol({ speed: top, torque: 300 }) });
      game.board(car.id);
      run(1.5, { forward: 1 });
      expect(rpm()).toBeCloseTo(top, 0);
      run(4, { forward: 1 });
      expect(rpm()).toBeCloseTo(top, 0);
      const fast = speed();
      run(1.2);
      expect(rpm()).toBeCloseTo(top * 0.2, 0);
      // El coche sigue rodando: no es que se haya parado.
      expect(speed()).toBeGreaterThan(fast * 0.6);
    },
  );

  it('sin gasolina se para, aunque el coche siga rodando', async () => {
    await setup({ at: [GATE.x, START[1], 400], motor: petrol({ speed: 5000, fuel: 0.02 }) });
    game.board(car.id);
    run(20, { forward: 1 });
    expect(fuelLeft().fuel).toBeLessThan(1e-6);
    expect(rpm()).toBeCloseTo(0, 0);
  });
});

it('al levantar el pie gasta mucho menos que acelerando', () => {
  game.board(car.id);
  run(2, { forward: 1 });
  const before = fuelLeft().burning;
  run(0.5);
  expect(before).toBeGreaterThan(0);
  expect(fuelLeft().burning).toBeLessThan(before * 0.5);
});

it('sin gasolina o sin aire no anda', async () => {
  await setup({ motor: petrol({ fuel: 0 }) });
  game.board(car.id);
  run(2, { forward: 1 });
  expect(Math.abs(speed())).toBeLessThan(0.05);
  const moon = PLACES.find(({ name }) => name === 'Luna')!.rules;
  await setup({}, undefined, moon);
  game.board(car.id);
  run(2, { forward: 1 });
  expect(fuelLeft().choked).toBe(true);
  expect(Math.abs(speed())).toBeLessThan(0.05);
});

it('al bajar, el jugador queda de pie a su izquierda y el coche frena solo', () => {
  game.board(car.id);
  run(1.5, { forward: 1 });
  game.leaveVehicle();
  expect(game.driving).toBeNull();
  const [x, y, z] = game.player.position;
  expect(x - place()[0]).toBeCloseTo(1.3, 1);
  expect(Math.abs(y)).toBeLessThan(0.1);
  expect(Math.abs(z - place()[2])).toBeLessThan(0.6);
  run(3);
  expect(Math.abs(speed())).toBeLessThan(0.05);
  // Y puede andar.
  run(1, { forward: 1, yaw: -Math.PI / 2 });
  expect(game.player.position[0]).toBeGreaterThan(x + 2);
});

it('si se apaga con alguien dentro, vuelve a su sitio y quien conducía queda a pie', () => {
  game.board(car.id);
  run(2, { forward: 1 });
  game.sync({ ...world, running: [] });
  run(6);
  expect(game.driving).toBeNull();
  expect(place()[2]).toBeCloseTo(START[2], 1);
  expect(game.player.position[1]).toBeCloseTo(0, 1);
});

it('volcado, con alguien dentro se pone de pie', async () => {
  await setup({ at: [4, 0.75, 16], turned: [0, 0, Math.PI / 2] });
  game.board(car.id);
  run(6);
  expect(upright()).toBeGreaterThan(0.98);
});

it('fijado a su sitio no se puede conducir', async () => {
  game.sync({ ...world, entities: { ...world.entities, [car.id]: { ...car, anchored: true } } });
  expect(game.board(car.id)).toBe(false);
  expect(game.driving).toBeNull();
});

it.each([500, 5000])('con %i N·m choca con el muro del final sin atravesarlo', async (torque) => {
  await setup({ motor: petrol({ torque }) });
  game.board(car.id);
  let farthest = 0;
  run(8, { forward: 1 }, () => (farthest = Math.max(farthest, place()[2])));
  expect(farthest).toBeLessThan(36.4);
  expect(farthest).toBeGreaterThan(34);
});

it('sin motor no anda, pero se puede subir', async () => {
  await setup({ motor: () => [] });
  expect(game.board(car.id)).toBe(true);
  run(2, { forward: 1 });
  expect(game.vehicleOf(car.id)!.motors).toEqual([]);
  expect(Math.abs(speed())).toBeLessThan(0.05);
});

it('con un motor eléctrico y su batería anda, y recupera energía al frenar', async () => {
  await setup({ motor: electric() });
  game.board(car.id);
  run(0.5);
  // Parado no gasta.
  expect(game.vehicleOf(car.id)!.energy).toBeLessThan(1);
  let failures = 0;
  run(3.5, { forward: 1 }, () => (failures += game.takeFailures().length));
  const { motors, energy, watts, charge, used } = game.vehicleOf(car.id)!;
  expect(motors).toEqual(['electric']);
  expect(speed() * 3.6).toBeGreaterThan(18);
  expect(watts).toBeGreaterThan(500);
  expect(charge).toBeLessThan(1);
  expect(used).toBe(0);
  // Lo que sale de la batería cubre, al menos, la energía de la marcha.
  const moving = 0.5 * (getEntityMass(car) + 80) * speed() ** 2;
  expect(energy).toBeGreaterThan(moving);
  expect(energy).toBeLessThan(moving * 5);
  run(1.5, { jump: true }, () => (failures += game.takeFailures().length));
  expect(game.vehicleOf(car.id)!.energy).toBeLessThan(energy * 0.98);
  expect(failures).toBe(0);
  run(2, { forward: -1 });
  expect(speed()).toBeLessThan(-0.5);
});

it('el eléctrico, sin cables, no anda', async () => {
  await setup({ motor: electric(false) });
  game.board(car.id);
  run(2, { forward: 1 });
  expect(game.vehicleOf(car.id)!.charge).toBeNull();
  expect(Math.abs(speed())).toBeLessThan(0.05);
});

it('el eléctrico gasta varias veces menos energía en el mismo recorrido', async () => {
  const spend = async (motor: Cargo) => {
    await setup({ motor });
    game.board(car.id);
    while (place()[2] < 26) run(1 / 60, { forward: 1 });
    const { used, energy } = game.vehicleOf(car.id)!;
    return used * 32e6 + energy;
  };
  const petrolEnergy = await spend(petrol());
  expect(petrolEnergy).toBeGreaterThan((await spend(electric())) * 2);
});

it('con los dos motores empujan los dos', async () => {
  const reach = async (motor: Cargo) => {
    await setup({ motor });
    game.board(car.id);
    run(1.5, { forward: 1 });
    return game.vehicleOf(car.id)!;
  };
  // La batería, delante del asiento, para que quepa todo.
  const hybrid: Cargo = (piece) => [...petrol({})(piece), ...electric()(piece)];
  const { motors, burning, watts } = await reach(hybrid);
  expect([...motors].sort()).toEqual(['electric', 'petrol']);
  expect(burning).toBeGreaterThan(0);
  expect(watts).toBeGreaterThan(0);
});

it('también anda con un motor y una batería corrientes, de 12 V', async () => {
  const plain: Cargo = (piece) => {
    const motor = loadOn(piece, 'motor.electric', {}, [-0.19, 0, 0]);
    const battery = loadOn(piece, 'electric.battery', { params: { width: 0.35 } }, [0.2, 0, 0]);
    const wires = ['+', '-'].map((end) =>
      createConnection('wire', battery.piece.id, motor.piece.id, { terminals: [end, end] }),
    );
    return [
      [motor.piece, motor.link],
      [battery.piece, battery.link],
      ...wires.map((wire) => [battery.piece, wire] as [EntityRecord, ConnectionRecord]),
    ];
  };
  await setup({ motor: plain });
  game.board(car.id);
  let failures = 0;
  run(5, { forward: 1 }, () => (failures += game.takeFailures().length));
  expect(failures).toBe(0);
  // Son poca cosa para un coche, pero lo mueven.
  expect(speed()).toBeGreaterThan(0.7);
});

it('se apaga aparcado, sin volver a donde se construyó, y entonces se puede trabajar en él', () => {
  game.board(car.id);
  run(1.5, { forward: 1 });
  expect(game.parkedAt(car.id)).toBeNull();
  run(3, { jump: true });
  game.leaveVehicle();
  run(1);
  const there = place();
  expect(Math.abs(there[2] - START[2])).toBeGreaterThan(1);
  const engine = Object.values(world.entities).find(({ type }) => type === 'motor.combustion')!;
  const pieces = game.parkedAt(engine.id)!;
  expect(pieces.map(({ id }) => id).sort()).toEqual([car.id, engine.id].sort());

  useWorldStore.setState(createHistory(world));
  parkVehicle(pieces);
  const parked = useWorldStore.getState().world;
  expect(parked.running).toEqual([]);
  game.sync(parked);
  expect(game.isActive(car.id)).toBe(false);
  place().forEach((n, i) => expect(Math.abs(n - there[i]!)).toBeLessThan(0.03));
  run(0.1);
  const [x, y, z] = place();
  expect(game.pick([x, y + 3, z], [0, -1, 0])?.target?.id).toBe(car.id);
});

describe('con el coche en marcha, en el modo construir', () => {
  let there: Vec3;
  let engine: string;

  beforeEach(() => {
    setCarFinder((id) => game.carPiecesOf(id));
    setRoom((pieces) => game.pushOut(pieces));
    useWorldStore.setState(createHistory(world));
    game.board(car.id);
    run(2, { forward: 1 });
    run(3, { jump: true });
    game.leaveVehicle();
    run(1);
    there = place();
    engine = Object.values(world.entities).find(({ type }) => type === 'motor.combustion')!.id;
    expect(Math.abs(there[2] - START[2])).toBeGreaterThan(1);
  });
  const isThere = () =>
    place().forEach((n, i) => expect(Math.abs(n - there[i]!)).toBeLessThan(0.05));

  it('quitar la soldadura del motor lo apaga donde está, y se deshace de una vez', () => {
    const weld = Object.values(world.connections).find(({ a }) => a === engine)!;
    removeConnection(weld.id);
    const after = useWorldStore.getState().world;
    expect(after.connections[weld.id]).toBeUndefined();
    expect(after.running).toEqual([]);
    game.sync(after);
    isThere();
    undo();
    expect(useWorldStore.getState().world.connections[weld.id]).toBeDefined();
  });

  it('con la herramienta de mover se apaga donde está; con la de seleccionar sigue en marcha', () => {
    select([car.id], 'replace');
    setTool('select');
    expect(useWorldStore.getState().world.running).not.toEqual([]);
    setTool('move');
    const after = useWorldStore.getState().world;
    expect(after.running).toEqual([]);
    game.sync(after);
    isThere();
    setTool('select');
  });
});

describe('tirado en la carretera, a más de 1 km', () => {
  const FAR: Vec3 = [GATE.x, START[1], 1200];

  beforeEach(async () => {
    await setup({ at: FAR });
    setCarFinder((id) => game.carPiecesOf(id));
    setRoom((pieces) => game.pushOut(pieces));
    useWorldStore.setState(createHistory(world));
    game.board(car.id);
    run(2, { forward: 1 });
  });

  it.each(['coche', 'motor'])('al parar el %s se queda donde está y vuelve a andar', (which) => {
    run(3, { jump: true });
    game.leaveVehicle();
    run(1);
    const there = place();
    expect(Math.abs(there[2] - FAR[2])).toBeGreaterThan(2);
    const engine = Object.values(world.entities).find(({ type }) => type === 'motor.combustion')!;
    toggleRunning(which === 'coche' ? car.id : engine.id);
    const stopped = useWorldStore.getState().world;
    expect(stopped.running).toEqual([]);
    game.sync(stopped);
    run(2);
    expect(game.isActive(car.id)).toBe(false);
    place().forEach((n, i) => expect(Math.abs(n - there[i]!)).toBeLessThan(0.05));

    toggleRunning(car.id);
    game.sync(useWorldStore.getState().world);
    expect(game.board(car.id)).toBe(true);
    run(2, { forward: 1 });
    expect(speed()).toBeGreaterThan(2);
  });

  it('también en marcha y con alguien dentro', () => {
    const there = place();
    toggleRunning(car.id);
    game.sync(useWorldStore.getState().world);
    run(1);
    expect(game.driving).toBeNull();
    expect(Math.abs(place()[2] - there[2])).toBeLessThan(0.1);
    expect(Math.abs(game.player.position[2] - there[2])).toBeLessThan(3);
  });

  it('se vuelve al instante a la entrada de la nave, y el coche se queda', () => {
    game.returnToStart();
    run(1);
    expect(game.driving).toBeNull();
    const { position } = createWorkshop().spawn;
    game.player.position.forEach((n, i) => expect(Math.abs(n - position[i]!)).toBeLessThan(0.1));
    expect(place()[2]).toBeGreaterThan(1000);
    // Y puede andar.
    run(1, { forward: 1 });
    expect(game.player.position[2]).toBeLessThan(position[2] - 1);
  });
});

it('la recta se cronometra sola, de la salida a la meta', async () => {
  const at: Vec3 = [ROAD.x, START[1], COURSE.start - 3];
  await setup({ at, rotation: quatFromEuler(0, Math.PI, 0) });
  expect(game.board(car.id)).toBe(true);
  run(1);
  expect(game.sprint!.state).toBe('ready');
  expect(game.sprint!.distance).toBeCloseTo(-3, 0);
  let seconds = 0;
  run(55, { forward: 1 }, () => {
    if (game.sprint!.state === 'running') seconds += 1 / 60;
  });
  const { state, standing, finish, split, top } = game.sprint!;
  expect(state).toBe('done');
  // Sin tocar el volante, sigue por su carril.
  expect(Math.abs(place()[0] - ROAD.x)).toBeLessThan(1.5);
  expect(standing).toBe(true);
  expect(finish!.time).toBeCloseTo(seconds, 1);
  expect(split!.time).toBeLessThan(finish!.time);
  expect(top).toBeGreaterThanOrEqual(finish!.speed);
  game.leaveVehicle();
  expect(game.sprint).toBeNull();
}, 180_000);

it('con cohetes salta más lejos por la rampa, y cae de pie', async () => {
  const jumpWith = async (count: number, frame = () => 1 / 60) => {
    const at: Vec3 = [JUMP.x, START[1], JUMP.lip - 230];
    const rockets: Cargo = (piece) =>
      [-0.36, 0.36].slice(0, count).map((x) => {
        const { piece: rocket, link } = loadOn(piece, 'motor.rocket', {}, [x, 0, 0]);
        return [rocket, link];
      });
    await setup({ at, rotation: quatFromEuler(0, Math.PI, 0) }, rockets);
    game.board(car.id);
    expect(game.jump).toBeNull();
    for (let i = 0; i < 60 * 40 && game.jump?.state !== 'done'; i++) {
      const left = JUMP.lip - place()[2];
      const intent = { forward: left > 0 ? 1 : 0, rockets: left < 120 };
      game.advance(frame(), { ...STILL, ...intent });
    }
    return game.jump!;
  };
  const [plain, boosted] = [await jumpWith(0), await jumpWith(2)];
  expect(plain.distance).toBeGreaterThan(15);
  expect(boosted.distance).toBeGreaterThan(plain.distance * 2);
  expect([plain.clean, boosted.clean]).toEqual([true, true]);
  // Con fotogramas irregulares, como los de verdad, mide lo mismo.
  let i = 0;
  const uneven = await jumpWith(2, () => [0.011, 0.024, 0.016, 0.031, 0.008][i++ % 5]!);
  expect(Math.abs(uneven.distance / boosted.distance - 1)).toBeLessThan(0.05);
  // Lo que da la parábola con esa velocidad y 16° en el borde, a 6 m de alto, sin contar el aire.
  const [ahead, up] = [Math.cos(0.279) * plain.speed, Math.sin(0.279) * plain.speed];
  const flight = (up + Math.sqrt(up ** 2 + 2 * 9.81 * 6.3)) / 9.81;
  expect(Math.abs(plain.distance - ahead * flight)).toBeLessThan(6);
}, 180_000);

it('a 180 km/h la rampa no lo frena ni lo hace girar', async () => {
  const at: Vec3 = [JUMP.x, START[1], JUMP.lip - 290];
  const rockets: Cargo = (piece) =>
    [-0.36, 0.36].map((x) => {
      const { piece: rocket, link } = loadOn(piece, 'motor.rocket', {}, [x, 0, 0]);
      return [rocket, link];
    });
  const motor = petrol({ torque: 150, speed: 6000 });
  await setup({ at, rotation: quatFromEuler(0, Math.PI, 0), motor }, rockets);
  game.board(car.id);
  let before = 0;
  for (let i = 0; i < 60 * 30 && game.jump?.state !== 'air'; i++) {
    const left = JUMP.lip - place()[2];
    if (left > JUMP.ramp) before = game.vehicleOf(car.id)!.speed;
    game.advance(1 / 60, { ...STILL, forward: 1, rockets: left < 200 });
  }
  expect(before).toBeGreaterThan(45);
  expect(game.jump!.speed).toBeGreaterThan(before * 0.95);
}, 120_000);
