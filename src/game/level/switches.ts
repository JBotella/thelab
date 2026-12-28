import type { Vec3 } from '@/core/math';
import { LIGHT_ZONES, type LightZone } from '@/entities/simulation';
import {
  atDoor,
  BUILDING,
  CHEMISTRY,
  DOORWAY,
  ELECTRONICS,
  HALF_D,
  PHYSICS,
  ROOM_DOOR,
  STORAGE,
  UPPER_FLOOR,
  WALL,
  type SideRoom,
} from './dimensions';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import type { Station } from './types';

const HEIGHT = 1.5;
/** m que sobresalen de la pared, y margen para acertar al mirarlos. */
const DEEP = 0.05;
const REACH = 0.08;

const ROOMS: readonly (readonly [LightZone, SideRoom])[] = [
  ['electronics', ELECTRONICS],
  ['chemistry', CHEMISTRY],
  ['physics', PHYSICS],
  ['storage', STORAGE],
];

/** Una placa en la pared con su tecla. `out`: hacia dónde mira. */
export function plate(b: LevelBuilder, at: Vec3, out: Vec3, width: number, station: Station) {
  const alongX = out[2] !== 0;
  const size = (w: number, h: number, d: number): Vec3 => (alongX ? [w, h, d] : [d, h, w]);
  const push = (by: number, y = 0): Vec3 => [at[0] + out[0] * by, at[1] + y, at[2] + out[2] * by];
  b.box('lab-white', push(DEEP / 2), size(width, 0.2, DEEP), DECOR);
  if (station.kind === 'light') {
    b.box('lab-graphite', push(DEEP + 0.008, 0.01), size(0.06, 0.1, 0.02), DECOR);
    b.box('lab-emergency', push(DEEP + 0.003, -0.072), size(0.03, 0.012, 0.01), DECOR);
  } else b.box('lab-screen', push(DEEP + 0.004), size(width * 0.8, 0.13, 0.01), DECOR);
  b.stations.push(station);
}

/** `out`: hacia dónde mira la placa. En ese sentido, solo lo que sobresale. */
export const boundsAround = ([x, y, z]: Vec3, width: number, out: Vec3) => {
  const [across, deep] = [width / 2 + REACH, DEEP + REACH];
  const [dx, dz] = out[2] !== 0 ? [across, deep] : [deep, across];
  return { min: [x - dx, y - 0.18, z - dz] as Vec3, max: [x + dx, y + 0.18, z + dz] as Vec3 };
};

export function lightSwitch(b: LevelBuilder, zone: LightZone, at: Vec3, out: Vec3) {
  const action = `las luces: ${LIGHT_ZONES[zone]}`;
  plate(b, at, out, 0.13, { kind: 'light', zone, action, bounds: boundsAround(at, 0.13, out) });
}

/** Rótulo luminoso de salida: no se apaga nunca. */
export const exitLight = (b: LevelBuilder, at: Vec3, alongX: boolean) =>
  b.box('lab-emergency', at, alongX ? [0.5, 0.14, 0.05] : [0.05, 0.14, 0.5], DECOR);

/** Interruptores junto a cada puerta, por fuera y por dentro, luces de salida y mandos del clima. */
export function buildSwitches(b: LevelBuilder) {
  const beside = ROOM_DOOR.width / 2 + 0.4;
  for (const [zone, room] of ROOMS) {
    const north = room.wall === 'north';
    const shifted = ([x, y, z]: Vec3): Vec3 => (north ? [x + beside, y, z] : [x, y, z + beside]);
    const inwards: Vec3 = north ? [0, 0, -1] : [1, 0, 0];
    const outwards: Vec3 = north ? [0, 0, 1] : [-1, 0, 0];
    lightSwitch(b, zone, shifted(atDoor(room, 0, HEIGHT)), outwards);
    lightSwitch(b, zone, shifted(atDoor(room, WALL, HEIGHT)), inwards);
    exitLight(b, atDoor(room, WALL + 0.03, ROOM_DOOR.height + 0.25), north);
  }

  // En la segunda planta, al llegar por la escalera.
  const { west, north } = BUILDING;
  lightSwitch(b, 'upper', [west, UPPER_FLOOR + HEIGHT, -HALF_D - 1.2], [1, 0, 0]);
  exitLight(b, [west + 0.03, UPPER_FLOOR + 2.4, (north - HALF_D) / 2 + 3], false);

  // A la derecha de la persiana, al lado de sus mandos: por dentro, la nave; por fuera, el patio.
  const x = DOORWAY.x + DOORWAY.width / 2 + 1.1;
  const [inside, outside] = [HALF_D, HALF_D + WALL];
  lightSwitch(b, 'hall', [x, HEIGHT, inside], [0, 0, -1]);
  lightSwitch(b, 'yard', [x, HEIGHT, outside], [0, 0, 1]);
  exitLight(b, [x - 0.25, 2.6, inside - 0.03], true);
  for (const [z, out] of [
    [inside, -1],
    [outside, 1],
  ] as const) {
    const at: Vec3 = [x + 0.95, HEIGHT, z];
    plate(b, at, [0, 0, out], 0.36, {
      kind: 'weather',
      action: 'Cambiar el clima y las luces',
      bounds: boundsAround(at, 0.36, [0, 0, out]),
    });
  }
}
