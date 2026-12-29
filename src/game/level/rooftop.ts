import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import { BUILDING, ROOM, WALL } from './dimensions';
import { buildFlight, STAIR } from './flight';
import { ALONG_X, ALONG_Z, type LevelBuilder } from './LevelBuilder';
import { SKYLIGHT } from './walls';

/** Cubierta: lo que se pisa y hasta dónde llega. */
const TOP = ROOM.height + 0.3;
const EAVE = 0.6;
const ROOF = {
  west: BUILDING.west - EAVE,
  east: BUILDING.east + EAVE,
  north: BUILDING.north - EAVE,
  south: BUILDING.south + EAVE,
} as const;

/** Escalera pegada a la fachada oeste, por fuera del alero: dos tramos con un descansillo. */
const X = ROOF.west - STAIR.side - 0.06;
const RUN = 0.28;
const STEPS = 22;
const LONG = STEPS * RUN;
const REST = 1.2;
const FOOT = 6.6;
const MIDDLE = TOP / 2;
/** z de cada tramo, por arriba. */
const FIRST = FOOT - LONG;
const SECOND = FIRST - REST - LONG;
/** Por donde se entra a la azotea. */
const ENTRY = [SECOND - 1.4, SECOND] as const;

function buildStairs(b: LevelBuilder) {
  const rails = [-1, 1] as const;
  const common = { x: X, steps: STEPS, run: RUN, down: 1, rails } as const;
  buildFlight(b, { ...common, top: MIDDLE, bottom: 0, start: FIRST });
  buildFlight(b, { ...common, top: TOP, bottom: MIDDLE, start: SECOND });
  const wide = STAIR.side * 2;
  const deck = (y: number, [z0, z1]: readonly [number, number]) => {
    const z = (z0 + z1) / 2;
    b.box('steel', [X, y - 0.05, z], [wide, 0.1, z1 - z0]);
    for (const h of [0.55, 1.05]) {
      b.cylinder('lab-safety', [X - STAIR.side, y + h, z], 0.025, z1 - z0, ALONG_Z);
    }
  };
  deck(MIDDLE, [FIRST - REST, FIRST]);
  deck(TOP, ENTRY);
  // El rellano de arriba se cierra por el fondo; el de en medio, por el lado de la pared.
  for (const h of [0.55, 1.05]) {
    b.cylinder('lab-safety', [X, TOP + h, ENTRY[0]], 0.025, wide, ALONG_X);
    b.cylinder('lab-safety', [X + STAIR.side, MIDDLE + h, FIRST - REST / 2], 0.025, REST, ALONG_Z);
  }
  // Pies de los descansillos, hasta el suelo.
  for (const [y, z0, z1] of [
    [MIDDLE, FIRST - REST, FIRST],
    [TOP, ...ENTRY],
  ] as const) {
    for (const z of [z0 + 0.08, z1 - 0.08]) {
      for (const side of [-1, 1]) {
        const at: Vec3 = [X + side * (STAIR.side - 0.06), (y - 0.1) / 2, z];
        b.box('lab-graphite', at, [0.1, y - 0.1, 0.1]);
      }
    }
  }
  b.sign({
    text: 'AZOTEA ↑',
    position: [BUILDING.west - WALL - 0.09, 2.1, FOOT + 0.35],
    rotation: [0, -Math.PI / 2, 0],
    width: 1.7,
    height: 0.42,
  });
}

/** Barandilla de todo el borde, con el hueco de la escalera. */
function buildRails(b: LevelBuilder) {
  const inset = 0.12;
  const [west, east] = [ROOF.west + inset, ROOF.east - inset];
  const [north, south] = [ROOF.north + inset, ROOF.south - inset];
  const run = (from: readonly [number, number], to: readonly [number, number]) => {
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    const long = Math.abs(dx) + Math.abs(dz);
    const [x, z] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    for (const h of [0.55, 1.05]) {
      b.cylinder('lab-safety', [x, TOP + h, z], 0.025, long, dx === 0 ? ALONG_Z : ALONG_X);
    }
    const count = Math.max(1, Math.round(long / 2.4));
    for (let i = 0; i <= count; i++) {
      const share = i / count;
      const post: Vec3 = [from[0] + dx * share, TOP + 0.53, from[1] + dz * share];
      b.cylinder('lab-safety', post, 0.025, 1.06);
    }
  };
  run([west, north], [east, north]);
  run([east, north], [east, south]);
  run([east, south], [west, south]);
  run([west, south], [west, ENTRY[1]]);
  run([west, ENTRY[0]], [west, north]);
  // Y alrededor de cada claraboya: es un cristal.
  for (const middle of SKYLIGHT.z) {
    const [left, right] = [SKYLIGHT.x[0] - 0.25, SKYLIGHT.x[1] + 0.25];
    const half = SKYLIGHT.width / 2 + 0.25;
    run([left, middle - half], [right, middle - half]);
    run([right, middle - half], [right, middle + half]);
    run([right, middle + half], [left, middle + half]);
    run([left, middle + half], [left, middle - half]);
  }
}

export function buildRooftop(b: LevelBuilder): void {
  buildStairs(b);
  buildRails(b);
}

/** Por encima de la cubierta; por el oeste enlaza con el camino que rodea la nave. */
export const rooftopZones = (margin: number): Bounds[] => [
  {
    min: [ROOF.west - 3, TOP + margin, ROOF.north - 3],
    max: [ROOF.east + 3, 14, ROOF.south + 3],
  },
];

/** Al pie de la escalera y arriba: para las pruebas. */
export const ROOF_STAIR = { x: X, foot: FOOT, top: TOP, entry: (ENTRY[0] + ENTRY[1]) / 2 } as const;
