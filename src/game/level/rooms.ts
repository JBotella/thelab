import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import {
  CHEMISTRY,
  ELECTRONICS,
  FAR_WALL,
  HALF_D,
  HALF_W,
  PHYSICS,
  ROOM_DOOR,
  ROOM_HEIGHT,
  ROOM_WIDTH,
  roomCenter,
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

/** Las paredes este y oeste de la nave, con las puertas de las salas. */
export function buildSharedWalls(b: LevelBuilder, height: number) {
  for (const side of [-1, 1] as const) {
    const rooms = SIDE_ROOMS.filter((room) => room.side === side);
    buildWall(b, {
      alongX: false,
      across: side * (HALF_W + WALL / 2),
      from: -HALF_D,
      to: HALF_D,
      height,
      openings: rooms.map(({ door }) => ({
        at: door,
        width: ROOM_DOOR.width,
        sill: 0,
        top: ROOM_DOOR.height,
      })),
      trims: [1, -1],
    });
  }
}

const inside = (side: 1 | -1): [number, number] =>
  side > 0 ? [HALF_W + WALL, FAR_WALL] : [-FAR_WALL, -HALF_W - WALL];

function buildShellOf(
  b: LevelBuilder,
  side: 1 | -1,
  from: number,
  to: number,
  windows: { readonly far?: readonly Opening[]; readonly south?: readonly Opening[] },
) {
  const [left, right] = inside(side);
  // Las paredes norte y sur llegan hasta la esquina de fuera.
  const [west, east] = side > 0 ? [left, right + WALL] : [left - WALL, right];
  const ends = { alongX: true, from: west, to: east, height: ROOM_HEIGHT } as const;
  buildWall(b, { ...ends, across: from - WALL / 2, trims: [1] });
  buildWall(b, { ...ends, across: to + WALL / 2, trims: [-1, 1], openings: windows.south });
  buildWall(b, {
    alongX: false,
    across: side * (FAR_WALL + WALL / 2),
    from,
    to,
    height: ROOM_HEIGHT,
    trims: [side > 0 ? -1 : 1],
    openings: windows.far,
  });
  const [centerX, centerZ] = [(west + east) / 2, (from + to) / 2];
  const depth = to - from + WALL * 2;
  const roof = ROOM_HEIGHT + 0.125;
  b.box(
    'lab-graphite',
    [centerX + side * 0.05, roof, centerZ],
    [east - west + 0.1, 0.25, depth + 0.2],
  );
  // El suelo de la nave sobresale medio metro: el de la sala empieza donde acaba.
  const start = HALF_W + 0.5;
  const end = FAR_WALL + WALL + 0.2;
  b.box('lab-floor', [(side * (start + end)) / 2, -0.25, centerZ], [end - start, 0.5, depth + 0.4]);
}

function buildLamps(b: LevelBuilder, room: SideRoom) {
  const [x, , z] = roomCenter(room);
  for (const dx of [-2.2, 2.2]) {
    b.box('lab-graphite', [x + dx, ROOM_HEIGHT - 0.06, z], [2.5, 0.1, 0.26], DECOR);
    b.box('lab-lamp', [x + dx, ROOM_HEIGHT - 0.125, z], [2.4, 0.04, 0.16], DECOR);
  }
}

export function buildRooms(b: LevelBuilder) {
  buildShellOf(b, -1, PHYSICS.from, ELECTRONICS.to, {
    far: [{ at: 4, width: 3, sill: 1.35, top: 3 }],
  });
  const [left, right] = inside(-1);
  // Entre física y electrónica.
  buildWall(b, {
    alongX: true,
    across: -WALL / 2,
    from: left,
    to: right,
    height: ROOM_HEIGHT,
    trims: [1, -1],
  });
  buildShellOf(b, 1, CHEMISTRY.from, CHEMISTRY.to, {
    south: [{ at: 16.2, width: 4, sill: 1.35, top: 3 }],
  });
  for (const room of SIDE_ROOMS) buildLamps(b, room);

  // Rótulos: el de química, sobre su puerta; los otros, en el borde del altillo que las tapa.
  const sign = ({ name, door }: SideRoom, x: number, y: number, turn: number) =>
    b.sign({
      text: name,
      position: [x, y, door],
      rotation: [0, turn, 0],
      width: name.length * 0.2 + 0.4,
      height: 0.42,
    });
  sign(CHEMISTRY, HALF_W - 0.1, 2.6, -Math.PI / 2);
  sign(PHYSICS, -HALF_W + 3.62, 2.68, Math.PI / 2);
  sign(ELECTRONICS, -HALF_W + 3.62, 2.68, Math.PI / 2);
}

/** Por dónde puede volar la cámara: cada sala y el hueco de su puerta. */
export const roomZones = (margin: number): Bounds[] =>
  SIDE_ROOMS.flatMap((room) => {
    const [x, , z] = roomCenter(room);
    const half: Vec3 = [ROOM_WIDTH / 2 - margin, 0, (room.to - room.from) / 2 - margin];
    const wall = room.side * (HALF_W + WALL / 2);
    const gap = ROOM_DOOR.width / 2 - margin;
    return [
      {
        min: [x - half[0], margin, z - half[2]],
        max: [x + half[0], ROOM_HEIGHT - margin, z + half[2]],
      },
      {
        min: [wall - 1, margin, room.door - gap],
        max: [wall + 1, ROOM_DOOR.height - margin, room.door + gap],
      },
    ];
  });
