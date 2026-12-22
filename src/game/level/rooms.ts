import type { Bounds } from '@/core/geometry';
import {
  atDoor,
  CHEMISTRY,
  ELECTRONICS,
  HALF_D,
  HALF_W,
  PHYSICS,
  ROOM_DOOR,
  ROOM_HEIGHT,
  roomCenter,
  STORAGE,
  SIDE_ROOMS,
  WALL,
  type SideRoom,
} from './dimensions';
import { DECOR, type LevelBuilder } from './LevelBuilder';

interface Opening {
  readonly at: number;
  readonly width: number;
  /** Alto del borde de abajo: 0 en una puerta. */
  readonly sill: number;
  readonly top: number;
}

interface Wall {
  readonly alongX: boolean;
  /** Centro de su grosor. */
  readonly across: number;
  readonly from: number;
  readonly to: number;
  readonly height: number;
  readonly openings?: readonly Opening[];
  /** Caras que llevan zócalo: hacia donde crece X o Z (1), o al revés. */
  readonly trims: readonly (1 | -1)[];
}

/** Pared con sus huecos. El zócalo se interrumpe en las puertas. */
export function buildWall(
  b: LevelBuilder,
  { alongX, across, from, to, height, openings = [], trims }: Wall,
) {
  const put = (
    material: Parameters<LevelBuilder['box']>[0],
    [start, end]: readonly [number, number],
    [low, high]: readonly [number, number],
    offset: number,
    thickness: number,
  ) => {
    const [along, y] = [(start + end) / 2, (low + high) / 2];
    b.box(
      material,
      alongX ? [along, y, across + offset] : [across + offset, y, along],
      alongX ? [end - start, high - low, thickness] : [thickness, high - low, end - start],
    );
  };
  const solid = (start: number, end: number, top: number) => {
    put('lab-wall', [start, end], [0, top], 0, WALL);
    for (const side of trims) {
      put('lab-petrol', [start, end], [0, 1.2], side * (WALL / 2 + 0.03), 0.06);
      put('lab-safety', [start, end], [1.2, 1.25], side * (WALL / 2 + 0.04), 0.08);
    }
  };
  let start = from;
  for (const { at, width, sill, top } of [...openings].sort((a, z) => a.at - z.at)) {
    const [left, right] = [at - width / 2, at + width / 2];
    solid(start, left, height);
    if (sill > 0) solid(left, right, sill);
    put('lab-wall', [left, right], [top, height], 0, WALL);
    // Marco, que sobresale de la pared por los dos lados.
    const [frame, deep] = [0.07, WALL + 0.2];
    const paint = sill > 0 ? 'lab-graphite' : 'lab-safety';
    put(paint, [left, left + frame], [sill, top], 0, deep);
    put(paint, [right - frame, right], [sill, top], 0, deep);
    put(paint, [left + frame, right - frame], [top - frame, top], 0, deep);
    if (sill > 0) {
      put(paint, [left + frame, right - frame], [sill, sill + frame], 0, deep);
      put('glass', [left + frame, right - frame], [sill + frame, top - frame], 0, 0.02);
      put(paint, [at - 0.025, at + 0.025], [sill + 0.05, top - 0.05], 0, 0.08);
    }
    start = right;
  }
  solid(start, to, height);
}

const openingsOf = (wall: SideRoom['wall']): Opening[] =>
  SIDE_ROOMS.filter((room) => room.wall === wall).map(({ door }) => ({
    at: door,
    width: ROOM_DOOR.width,
    sill: 0,
    top: ROOM_DOOR.height,
  }));

/** Las paredes de la nave sin persiana: norte, este y oeste, con las puertas de las salas. */
export function buildHallWalls(b: LevelBuilder, height: number) {
  const across = { alongX: false, from: -HALF_D, to: HALF_D, height } as const;
  buildWall(b, { ...across, across: -HALF_W - WALL / 2, trims: [1] });
  buildWall(b, {
    ...across,
    across: HALF_W + WALL / 2,
    openings: openingsOf('east'),
    trims: [1, -1],
  });
  buildWall(b, {
    alongX: true,
    across: -HALF_D - WALL / 2,
    from: -HALF_W - WALL,
    to: HALF_W + WALL,
    height,
    openings: openingsOf('north'),
    trims: [1, -1],
  });
}

/** Lo que cierra una sala o varias seguidas: paredes de fuera, cubierta y suelo. */
function buildShellOf(
  b: LevelBuilder,
  wall: SideRoom['wall'],
  [left, right]: readonly [number, number],
  [from, to]: readonly [number, number],
  westWindow?: Opening,
) {
  // Las esquinas son de las paredes que van a lo largo de X. La nave pone la que falta.
  const [west, east] = [wall === 'north' ? left - WALL : left, right + WALL];
  const alongX = { alongX: true, from: west, to: east, height: ROOM_HEIGHT } as const;
  const alongZ = { alongX: false, from, to, height: ROOM_HEIGHT } as const;
  buildWall(b, { ...alongX, across: from - WALL / 2, trims: wall === 'north' ? [1] : [1, -1] });
  buildWall(b, { ...alongZ, across: right + WALL / 2, trims: [-1] });
  if (wall === 'north') {
    const openings = westWindow && [westWindow];
    buildWall(b, { ...alongZ, across: left - WALL / 2, trims: [1], openings });
  } else buildWall(b, { ...alongX, across: to + WALL / 2, trims: [-1, 1] });

  const [north, south] = [from - WALL, wall === 'north' ? to : to + WALL];
  const slab = (
    material: Parameters<LevelBuilder['box']>[0],
    y: number,
    height: number,
    [x0, x1]: readonly [number, number],
    [z0, z1]: readonly [number, number],
  ) => b.box(material, [(x0 + x1) / 2, y, (z0 + z1) / 2], [x1 - x0, height, z1 - z0]);
  // La cubierta y el suelo sobresalen un poco, menos contra la nave. El suelo de la nave sobresale
  // medio metro: el de la sala empieza donde acaba.
  slab(
    'lab-graphite',
    ROOM_HEIGHT + 0.125,
    0.25,
    [wall === 'north' ? west - 0.1 : west, east + 0.1],
    wall === 'north' ? [north - 0.1, south] : [north, south + 0.1],
  );
  slab(
    'lab-floor',
    -0.25,
    0.5,
    [wall === 'north' ? west - 0.2 : HALF_W + 0.5, east + 0.2],
    [north - 0.2, wall === 'north' ? -HALF_D - 0.5 : south + 0.2],
  );
}

function buildLamps(b: LevelBuilder, room: SideRoom) {
  const [x, , z] = roomCenter(room);
  for (const dx of [-2.2, 2.2]) {
    b.box('lab-graphite', [x + dx, ROOM_HEIGHT - 0.06, z], [2.5, 0.1, 0.26], DECOR);
    b.box('lab-lamp', [x + dx, ROOM_HEIGHT - 0.125, z], [2.4, 0.04, 0.16], DECOR);
  }
}

export function buildRooms(b: LevelBuilder) {
  const [from, to] = PHYSICS.z;
  buildShellOf(b, 'north', [ELECTRONICS.x[0], PHYSICS.x[1]], [from, to], {
    at: -12.4,
    width: 3,
    sill: 1.35,
    top: 3,
  });
  for (const { x } of [CHEMISTRY, PHYSICS]) {
    buildWall(b, {
      alongX: false,
      across: x[0] - WALL / 2,
      from,
      to,
      height: ROOM_HEIGHT,
      trims: [1, -1],
    });
  }
  // Su pared norte cierra también el trozo de física que asoma por detrás de la nave.
  buildShellOf(b, 'east', STORAGE.x, STORAGE.z);
  for (const room of SIDE_ROOMS) {
    buildLamps(b, room);
    // Rótulo sobre la puerta. Todos iguales, y con aire hasta los pilares.
    b.sign({
      text: room.name,
      position: atDoor(room, -0.1, 3),
      rotation: [0, room.wall === 'north' ? 0 : -Math.PI / 2, 0],
      width: 2.7,
      height: 0.56,
    });
  }
}

/** Por dónde puede volar la cámara: cada sala y el hueco de su puerta. */
export const roomZones = (margin: number): Bounds[] =>
  SIDE_ROOMS.flatMap((room) => {
    const { x, z, wall } = room;
    const [cx, cy, cz] = atDoor(room, WALL / 2, ROOM_DOOR.height / 2);
    const gap = ROOM_DOOR.width / 2 - margin;
    const [dx, dz] = wall === 'north' ? [gap, 1] : [1, gap];
    const dy = ROOM_DOOR.height / 2 - margin;
    return [
      {
        min: [x[0] + margin, margin, z[0] + margin],
        max: [x[1] - margin, ROOM_HEIGHT - margin, z[1] - margin],
      },
      { min: [cx - dx, cy - dy, cz - dz], max: [cx + dx, cy + dy, cz + dz] },
    ];
  });
