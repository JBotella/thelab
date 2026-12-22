import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import {
  atDoor,
  BUILDING,
  CHEMISTRY,
  HALF_D,
  HALF_W,
  PHYSICS,
  ROOM,
  ROOM_DOOR,
  ROOM_HEIGHT,
  SIDE_ROOMS,
  UPPER_FLOOR,
  WALL,
  type SideRoom,
} from './dimensions';
import { ALONG_X, ALONG_Z, DECOR, type LevelBuilder } from './LevelBuilder';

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

const windows = (sill: number, top: number, centers: readonly number[]): Opening[] =>
  centers.map((at) => ({ at, width: 3, sill, top }));
/** Ventanas de la segunda planta. */
const UPPER_WINDOWS = [UPPER_FLOOR + 0.9, UPPER_FLOOR + 2.5] as const;

/** Las tres paredes de fuera sin persiana, de suelo a cubierta. */
export function buildOuterWalls(b: LevelBuilder, height: number) {
  const { west, east, north, south } = BUILDING;
  const alongZ = { alongX: false, from: north, to: south, height } as const;
  buildWall(b, {
    ...alongZ,
    across: west - WALL / 2,
    openings: windows(1.35, 3, [-12.4]),
    trims: [1, -1],
  });
  buildWall(b, {
    ...alongZ,
    across: east + WALL / 2,
    openings: windows(...UPPER_WINDOWS, [-12.8, -4, 3.5]),
    trims: [1, -1],
  });
  // Las esquinas son de esta.
  buildWall(b, {
    alongX: true,
    across: north - WALL / 2,
    from: west - WALL,
    to: east + WALL,
    height,
    openings: windows(...UPPER_WINDOWS, [-8.5, -2, 9, 15.5]),
    trims: [1, -1],
  });
}

/** Las paredes que separan los laboratorios y el almacén. Encima va la segunda planta. */
function buildInnerWalls(b: LevelBuilder) {
  const both = { height: ROOM_HEIGHT, trims: [1, -1] } as const;
  buildWall(b, {
    ...both,
    alongX: true,
    across: -HALF_D - WALL / 2,
    from: BUILDING.west,
    to: BUILDING.east,
    openings: openingsOf('north'),
  });
  buildWall(b, {
    ...both,
    alongX: false,
    across: HALF_W + WALL / 2,
    from: -HALF_D,
    to: HALF_D,
    openings: openingsOf('east'),
  });
  for (const { x } of [CHEMISTRY, PHYSICS]) {
    buildWall(b, {
      ...both,
      alongX: false,
      across: x[0] - WALL / 2,
      from: BUILDING.north,
      to: -HALF_D - WALL,
    });
  }
}

/** Repartidas por la sala: una cada 4,4 m a lo largo de X, en filas cada 8 m. */
function buildLamps(
  b: LevelBuilder,
  { x, z }: Pick<SideRoom, 'x' | 'z'>,
  ceiling: number,
  drop = 0,
) {
  const spread = ([from, to]: readonly [number, number], gap: number) => {
    const count = Math.max(1, Math.round((to - from) / gap));
    return Array.from({ length: count }, (_, i) => from + ((i + 0.5) * (to - from)) / count);
  };
  const y = ceiling - drop;
  for (const at of spread(x, 4.4)) {
    for (const across of spread(z, 8)) {
      b.box('lab-graphite', [at, y - 0.06, across], [2.5, 0.1, 0.26], DECOR);
      b.box('lab-lamp', [at, y - 0.125, across], [2.4, 0.04, 0.16], DECOR);
      if (drop === 0) continue;
      for (const side of [-1, 1]) {
        b.cylinder('lab-graphite', [at + side, ceiling - drop / 2, across], 0.012, drop, DECOR);
      }
    }
  }
}

/** Donde llega la escalera que sube desde el altillo: ahí no hay barandilla. */
const LANDING = BUILDING.west + 1.75;

/** Suelo de la segunda planta, en L alrededor de la zona diáfana, con su barandilla. */
function buildUpperFloor(b: LevelBuilder) {
  const { west, east, north, south } = BUILDING;
  const slab = ([x0, x1]: readonly [number, number], [z0, z1]: readonly [number, number]) => {
    const [x, z, w, d] = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0];
    b.box('lab-graphite', [x, ROOM_HEIGHT + 0.1, z], [w, 0.2, d]);
    b.box('lab-floor', [x, UPPER_FLOOR - 0.05, z], [w, 0.1, d]);
  };
  slab([west, east], [north, -HALF_D]);
  slab([HALF_W, east], [-HALF_D, south]);

  // Canto naranja, como el del altillo.
  const edge = UPPER_FLOOR - 0.15;
  b.box('lab-safety', [0, edge, -HALF_D + 0.02], [HALF_W * 2, 0.27, 0.06]);
  b.box('lab-safety', [HALF_W - 0.02, edge, 0.025], [0.06, 0.27, HALF_D * 2 - 0.05]);

  const [railZ, railX] = [-HALF_D - 0.1, HALF_W + 0.1];
  for (const h of [0.55, 1.05]) {
    const y = UPPER_FLOOR + h;
    b.cylinder('lab-safety', [(LANDING + railX) / 2, y, railZ], 0.025, railX - LANDING, ALONG_X);
    b.cylinder('lab-safety', [railX, y, (railZ + south) / 2], 0.025, south - railZ, ALONG_Z);
  }
  const posts = (from: number, to: number, place: (at: number) => Vec3) => {
    const count = Math.round((to - from) / 1.6);
    for (let i = 0; i <= count; i++) {
      b.cylinder('lab-safety', place(from + (i * (to - from)) / count), 0.025, 1.06);
    }
  };
  posts(LANDING, railX, (x) => [x, UPPER_FLOOR + 0.53, railZ]);
  posts(railZ + 1.6, south - 0.05, (z) => [railX, UPPER_FLOOR + 0.53, z]);

  buildLamps(b, { x: [west, east], z: [north, -HALF_D] }, ROOM.height, 0.5);
  buildLamps(b, { x: [HALF_W, east], z: [-HALF_D, south] }, ROOM.height, 0.5);
  b.sign({
    text: 'SEGUNDA PLANTA',
    position: [3.5, UPPER_FLOOR + 1.9, north + 0.1],
    rotation: [0, 0, 0],
    width: 4,
    height: 0.7,
  });
}

export function buildRooms(b: LevelBuilder) {
  buildInnerWalls(b);
  buildUpperFloor(b);
  for (const room of SIDE_ROOMS) {
    buildLamps(b, room, ROOM_HEIGHT);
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

/** Por dónde puede volar la cámara en la segunda planta: se asoma a la zona diáfana. */
export const upperZones = (margin: number): Bounds[] => {
  const { west, east, north, south } = BUILDING;
  const [low, high] = [UPPER_FLOOR + margin, ROOM.height - margin];
  return [
    { min: [west + margin, low, north + margin], max: [east - margin, high, -HALF_D + 1] },
    { min: [HALF_W - 1, low, -HALF_D - 1], max: [east - margin, high, south - margin] },
  ];
};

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
