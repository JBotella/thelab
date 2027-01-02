import { afterEach, describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { placePart, placesAlong } from '@/editor/mounting';
import type { SurfaceHit } from '@/editor/placement';
import { createEntity } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import {
  atDoor,
  ROOM,
  SIDE_ROOMS,
  BASEMENT,
  STAIRWELL,
  UPPER_FLOOR,
  FIELDS,
  COMPOUND,
  DOME,
  PATH_EDGE,
  OBSERVATORY,
} from '@/game/level/dimensions';
import { isOnPlaza, PLAZA } from '@/game/level/exhibits';
import { outbuildingAt, zoneAt } from '@/game/level/zones';
import { ROOF_STAIR } from '@/game/level/rooftop';
import { createWorkshop } from '@/game/level/workshop';
import { PLAYER, type PlayerIntent } from '@/game/player/Player';
import { GameRuntime } from './GameRuntime';

const IDLE: PlayerIntent = { forward: 0, strafe: 0, jump: false, sprint: false, yaw: 0 };
const SPAWN: Vec3 = [5.2, 0.05, 6.4];

let runtime: GameRuntime;

async function start(position: Vec3 = SPAWN, entities: EntityRecord[] = []) {
  const level = createWorkshop();
  runtime = await GameRuntime.create(
    { ...level, spawn: { ...level.spawn, position } },
    {
      ...createStarterWorld(),
      entities: Object.fromEntries(entities.map((e) => [e.id, e])),
      connections: {},
    },
  );
}

/** Avanza a 60 FPS y devuelve la altura máxima de los pies. */
function run(seconds: number, intent: Partial<PlayerIntent> = {}) {
  let top = -Infinity;
  for (let i = 0; i < seconds * 60; i++) {
    runtime.advance(1 / 60, { ...IDLE, ...intent });
    top = Math.max(top, runtime.player.position[1]);
  }
  return top;
}

describe('jugador en el taller (sin navegador)', () => {
  afterEach(() => runtime.dispose());

  it('cae y se apoya en el suelo', async () => {
    await start();
    run(1);
    expect(runtime.player.grounded).toBe(true);
    expect(runtime.player.position[1]).toBeCloseTo(0, 1);
  });

  it('camina hacia donde mira y a la velocidad prevista', async () => {
    await start();
    run(0.5);
    const [x0, , z0] = runtime.player.position;
    run(1, { forward: 1 });
    const [x, , z] = runtime.player.position;
    expect(x).toBeCloseTo(x0, 1);
    expect(z0 - z).toBeGreaterThan(PLAYER.walkSpeed * 0.85);
    expect(z0 - z).toBeLessThanOrEqual(PLAYER.walkSpeed);
  });

  it('salta la altura configurada y vuelve al suelo', async () => {
    await start();
    run(0.5);
    const top = run(0.4, { jump: true });
    expect(top).toBeGreaterThan(PLAYER.jumpHeight * 0.9);
    expect(top).toBeLessThan(PLAYER.jumpHeight * 1.1);
    run(1);
    expect(runtime.player.grounded).toBe(true);
  });

  it('no atraviesa las paredes aunque corra', async () => {
    await start();
    for (const yaw of [0, -Math.PI / 2, Math.PI, Math.PI / 2, 0.7, 2.4]) {
      run(6, { forward: 1, sprint: true, yaw });
      const [x, y, z] = runtime.player.position;
      expect(Math.abs(x)).toBeLessThan(ROOM.width / 2);
      expect(Math.abs(z)).toBeLessThan(ROOM.depth / 2);
      // Por la escalera del sótano sí se puede bajar.
      if (y < -0.1) expect(x < STAIRWELL.x[1] || zoneAt([x, y, z]) === 'basement').toBe(true);
      expect(y).toBeGreaterThan(BASEMENT.floor - 0.1);
    }
  });

  it.each(SIDE_ROOMS.map((room) => [room.name, room] as const))(
    'entra andando en la sala de %s',
    async (_, room) => {
      await start(atDoor(room, -2.5, 0.05));
      run(3.5, { forward: 1, yaw: room.wall === 'north' ? 0 : -Math.PI / 2 });
      const [x, y, z] = runtime.player.position;
      expect(room.wall === 'north' ? -z : x).toBeGreaterThan(atDoor(room, 1)[0] > 12 ? 13 : 9);
      expect(y).toBeCloseTo(0, 1);
    },
  );

  it('sube del suelo a la segunda planta por los dos tramos de escalera', async () => {
    await start([-11.05, 0.05, 7.3]);
    // Hasta el pasillo, por delante de las mesas de la pared del fondo.
    for (let i = 0; i < 90 && runtime.player.position[2] > -10; i++) run(0.1, { forward: 1 });
    const [x, y, z] = runtime.player.position;
    expect(y).toBeCloseTo(UPPER_FLOOR, 1);
    expect(z).toBeLessThan(-8.5);
    // Y se puede recorrer hasta encima del almacén, sin caerse.
    run(12, { forward: 1, yaw: -Math.PI / 2 });
    expect(runtime.player.position[0]).toBeGreaterThan(x + 15);
    expect(runtime.player.position[1]).toBeCloseTo(UPPER_FLOOR, 1);
  });

  it('baja al sótano, entra en el túnel y en la cámara, y vuelve a subir', async () => {
    await start([-11.05, 0.05, -7.4]);
    const walk = (yaw: number, isThere: (at: Vec3) => boolean) => {
      for (let i = 0; i < 100 && !isThere(runtime.player.position); i++) {
        run(0.1, { forward: 1, yaw });
      }
      expect(isThere(runtime.player.position)).toBe(true);
    };
    // Hasta el pie de la escalera.
    walk(Math.PI, ([, , z]) => z > 1);
    expect(runtime.player.position[1]).toBeCloseTo(BASEMENT.floor, 1);
    // Al túnel, a lo largo del cristal; de vuelta, y a la cámara.
    walk(-Math.PI / 2, ([x]) => x > -9);
    walk(runtime.player.position[2] > -0.6 ? 0 : Math.PI, ([, , z]) => Math.abs(z + 0.6) < 0.4);
    walk(-Math.PI / 2, ([x]) => x > 8);
    walk(Math.PI / 2, ([x]) => x < -8.5);
    walk(0, ([, , z]) => z < -4.3);
    walk(-Math.PI / 2, ([x]) => x > 9);
    expect(runtime.player.position[1]).toBeCloseTo(BASEMENT.floor, 1);
    // A las salas de debajo de los laboratorios: a la primera, por el pasillo a la tercera y, a la vuelta, a la segunda.
    const go = (axis: 0 | 2, goal: number) => {
      const isMore = goal > runtime.player.position[axis];
      const yaw = axis === 0 ? (isMore ? -Math.PI / 2 : Math.PI / 2) : isMore ? Math.PI : 0;
      walk(yaw, (at) => (isMore ? at[axis] > goal : at[axis] < goal));
    };
    for (const [axis, goal] of [
      ...([
        [0, 4],
        [2, -6],
        [0, -6],
        [2, -11],
        [2, -6],
        [0, 2],
        [2, -9.55],
        [0, 12],
      ] as const),
      ...([
        [0, 2],
        [2, -13],
        [2, -6],
        [0, -8.5],
      ] as const),
    ])
      go(axis, goal);
    expect(runtime.player.position[1]).toBeCloseTo(BASEMENT.floor, 1);
    walk(Math.PI, ([, , z]) => z > 1.2);
    // Y otra vez arriba, hasta salir a la nave.
    walk(Math.PI / 2, ([x]) => x < -10.9);
    walk(0, ([, , z]) => z < -6.4);
    expect(runtime.player.position[1]).toBeCloseTo(0, 1);
    walk(-Math.PI / 2, ([x]) => x > -7);
    expect(runtime.player.position[1]).toBeCloseTo(0, 1);
  });

  it('entra en «Campos y partículas» y en sus cuatro salas, y no se sale al campo', async () => {
    const { x: across, hall, doors, door } = FIELDS;
    await start([door.x, 0.05, PATH_EDGE.north + 2]);
    const go = (axis: 0 | 2, goal: number) => {
      const at = () => runtime.player.position[axis];
      const isMore = goal > at();
      const yaw = axis === 0 ? (isMore ? -Math.PI / 2 : Math.PI / 2) : isMore ? Math.PI : 0;
      for (let i = 0; i < 100 && (isMore ? at() < goal : at() > goal); i++)
        run(0.1, { forward: 1, yaw });
      expect(isMore ? at() > goal : at() < goal, `hasta ${goal}`).toBe(true);
    };
    go(2, doors.south);
    for (const at of [across[0] + 4, across[1] - 4, 1]) go(0, at);
    for (const side of [hall[0] + 1, hall[1] - 1]) {
      go(0, side);
      go(2, doors.north);
      go(0, side < 1 ? across[0] + 4 : across[1] - 4);
      go(0, side < 1 ? side : side);
      go(2, doors.south);
    }
    expect(outbuildingAt(runtime.player.position)).toBe(2);
  });

  it('una sola valla lo rodea todo, y por ningún lado se sale', async () => {
    await start([0, 0.05, 20]);
    const { west, east, north, south } = COMPOUND;
    for (const [at, yaw] of [
      [[west + 3, 0.05, 30], Math.PI / 2],
      [[east - 3, 0.05, 0], -Math.PI / 2],
      [[0, 0.05, north + 3], 0],
      [[10, 0.05, south - 3], Math.PI],
    ] as const) {
      for (const turn of [0, 0.7, -0.7]) {
        runtime.player.respawn(at);
        run(3, { forward: 1, yaw: yaw + turn });
        const [x, , z] = runtime.player.position;
        expect(x > west && x < east && z > north && z < south, `${at.join()}: ${x}, ${z}`).toBe(
          true,
        );
      }
    }
  });

  it('del patio a Astronomía, y de vuelta por la calle al planetario', async () => {
    await start([-24.5, 0.05, 11]);
    const go = (axis: 0 | 2, goal: number) => {
      const at = () => runtime.player.position[axis];
      const isMore = goal > at();
      const yaw = axis === 0 ? (isMore ? -Math.PI / 2 : Math.PI / 2) : isMore ? Math.PI : 0;
      for (let i = 0; i < 120 && (isMore ? at() < goal : at() > goal); i++)
        run(0.1, { forward: 1, yaw });
      expect(isMore ? at() > goal : at() < goal, `hasta ${goal}`).toBe(true);
    };
    go(2, OBSERVATORY.door.z + 0.5);
    go(0, -31);
    expect(zoneAt(runtime.player.position)).toBe('observatory');
    // Al entrar recto no se pisa la báscula de los otros mundos.
    expect(isOnPlaza(runtime.player.position)).toBe(false);
    // El planetario tiene una sola puerta, la de la calle.
    go(0, -24.5);
    go(2, DOME.z);
    go(0, DOME.x + 4.5);
    expect(zoneAt(runtime.player.position)).toBe('dome');
  });

  it('en la plaza de los otros mundos se salta seis veces más, y fuera no', async () => {
    const leap = async (at: Vec3) => {
      await start(at);
      run(0.5);
      let most = 0;
      for (let i = 0; i < 360; i++) {
        run(1 / 60, { jump: i === 0 });
        most = Math.max(most, runtime.player.position[1]);
      }
      return most;
    };
    const here = await leap([0, 0.05, 20]);
    expect((await leap([PLAZA.x, 0.05, PLAZA.z])) / here).toBeCloseTo(6.06, 0);
  });

  it('sube a la azotea por fuera, y su barandilla no deja caer', async () => {
    await start([ROOF_STAIR.x, 0.05, ROOF_STAIR.foot + 1]);
    run(12, { forward: 1 });
    expect(runtime.player.position[1]).toBeCloseTo(ROOF_STAIR.top, 1);
    run(4, { forward: 1, yaw: -Math.PI / 2 });
    expect(runtime.player.position[0]).toBeGreaterThan(-9);
    run(8, { forward: 1, yaw: Math.PI });
    expect(runtime.player.position[1]).toBeCloseTo(ROOF_STAIR.top, 1);
    run(12, { forward: 1, yaw: 0 });
    expect(runtime.player.position[1]).toBeCloseTo(ROOF_STAIR.top, 1);
  });

  it('se da la vuelta a la nave por el camino', async () => {
    await start([-20, 0.05, 9]);
    const walk = (yaw: number, isThere: (at: Vec3) => boolean) => {
      for (let i = 0; i < 150 && !isThere(runtime.player.position); i++) {
        run(0.1, { forward: 1, sprint: true, yaw });
      }
      expect(isThere(runtime.player.position)).toBe(true);
    };
    walk(0, ([, , z]) => z < -25);
    walk(-Math.PI / 2, ([x]) => x > 27);
    walk(Math.PI, ([, , z]) => z > 9);
    expect(runtime.player.position[1]).toBeCloseTo(0, 1);
  });

  it('sube la escalera hasta el altillo', async () => {
    await start([-11.05, 0.05, 7.3]);
    run(3, { forward: 1 });
    expect(runtime.player.position[1]).toBeCloseTo(2.6, 1);
  });

  it('las piezas bloquean el paso y dejan de hacerlo al eliminarlas', async () => {
    const wall = createEntity('primitive.box', {
      transform: { position: [5.2, 1, 4] },
      params: { width: 3, height: 2, depth: 0.5 },
    });
    await start(SPAWN, [wall]);
    run(2, { forward: 1 });
    expect(runtime.player.position[2]).toBeGreaterThan(4.5);

    runtime.sync({ ...createStarterWorld(), entities: {}, connections: {} });
    run(1, { forward: 1 });
    expect(runtime.player.position[2]).toBeLessThan(4);
  });
});

describe('selección y construcción', () => {
  afterEach(() => runtime.dispose());

  it('el rayo distingue las piezas del escenario y sigue los cambios', async () => {
    const entity = createEntity('primitive.box', { transform: { position: [0, 0.5, 0] } });
    await start(SPAWN, [entity]);
    run(0.1);
    const hit = runtime.pick([0, 3, 0], [0, -1, 0]);
    expect(hit?.target?.id).toBe(entity.id);
    expect(hit?.point[1]).toBeCloseTo(1);
    expect(hit?.normal[1]).toBeCloseTo(1);

    runtime.sync({ ...createStarterWorld(), entities: {}, connections: {} });
    run(0.1);
    const floor = runtime.pick([0, 3, 0], [0, -1, 0]);
    expect(floor?.target).toBeNull();
    expect(floor?.point[1]).toBeCloseTo(0);
  });

  it('el jugador sale de una pieza construida sobre él', async () => {
    await start();
    run(0.5);
    const entity = createEntity('primitive.box', { transform: { position: [5.2, 0.5, 6.4] } });
    runtime.sync({
      ...createStarterWorld(),
      entities: { [entity.id]: entity },
      connections: {},
    });
    run(0.1);
    runtime.player.escapeObstacles();
    run(0.5);
    expect(runtime.player.position[1]).toBeCloseTo(1, 1);
    expect(runtime.player.grounded).toBe(true);
  });
});

it('el documento del mundo sobrevive a JSON sin pérdidas', () => {
  const world = createStarterWorld();
  expect(JSON.parse(JSON.stringify(world))).toEqual(world);
});

it('en un eje clavado en la pared siempre hay sitio para un engranaje, se señale donde se señale', async () => {
  await start();
  runtime.advance(1 / 30, IDLE);
  const wall = runtime.pick([8, 1.5, 1.5], [1, 0, 0])!;
  const axle = placePart(createEntity('mechanics.axle'), wall, { yaw: 0, grid: 0.05 }, []).entity;
  runtime.sync({ ...createStarterWorld(), connections: {}, entities: { [axle.id]: axle } });
  runtime.advance(1 / 30, IDLE);
  const gear = createEntity('mechanics.gear');
  const fits = (place: SurfaceHit) => {
    const { entity, connection } = placePart(gear, place, { yaw: 0, grid: 0.05 }, [axle]);
    return runtime.overlapOf([entity], [connection!]) === null;
  };
  // Junto a la pared tropieza con sus relieves; algo más allá, cabe.
  const pointed = { point: wall.point, normal: wall.normal, target: axle };
  expect(fits(pointed)).toBe(false);
  expect([...placesAlong(gear, pointed, [axle])].some(fits)).toBe(true);
  runtime.dispose();
});
