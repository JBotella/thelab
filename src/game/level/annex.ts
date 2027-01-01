import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import { ANNEX, PATH_EDGE, WALL } from './dimensions';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import { exitLight, lightSwitch } from './switches';

const { x: ACROSS, z: ALONG, height: HEIGHT, door: DOOR } = ANNEX;
const [WEST, EAST] = ACROSS;
const [NORTH, SOUTH] = ALONG;
const [MIDDLE_X, MIDDLE_Z] = [(WEST + EAST) / 2, (NORTH + SOUTH) / 2];
/** Banda de cristal en lo alto de las paredes sur y oeste. */
const GLAZING = [6.3, 7.6] as const;
/** Paso entre el camino de la nave y la fachada. */
const APRON = { from: DOOR.z - 2.9, to: DOOR.z + 2.9 } as const;
/** Hueco en la valla del camino, en z. */
export const ANNEX_GATE = { from: DOOR.z - 2.6, to: DOOR.z + 2.6 } as const;
/** x de los pórticos que sujetan la cubierta. */
const FRAMES = [-43, -39, -35, -31] as const;

/** Alrededor no hay árboles: dejarían sin sitio a quien pasa. */
export const isNearAnnex = (x: number, z: number) =>
  x > WEST - 5 && x < PATH_EDGE.west + 3 && z > NORTH - 5 && z < 13;

/** Caja entre dos esquinas. */
const between = (
  b: LevelBuilder,
  material: Parameters<LevelBuilder['box']>[0],
  from: Vec3,
  to: Vec3,
) =>
  b.box(
    material,
    [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
    [to[0] - from[0], to[1] - from[1], to[2] - from[2]],
  );

function buildWalls(b: LevelBuilder): void {
  const [west, east, north, south] = [WEST - WALL, EAST + WALL, NORTH - WALL, SOUTH + WALL];
  const [sill, top] = GLAZING;
  // Las del norte y el sur llegan hasta las esquinas.
  between(b, 'lab-wall', [west, 0, north], [east, HEIGHT, NORTH]);
  between(b, 'lab-wall', [west, 0, SOUTH], [east, sill, south]);
  between(b, 'lab-wall', [west, top, SOUTH], [east, HEIGHT, south]);
  between(
    b,
    'glass',
    [west + 0.1, sill - 0.02, SOUTH + 0.12],
    [east - 0.1, top + 0.02, SOUTH + 0.18],
  );
  between(b, 'lab-wall', [west, 0, NORTH], [WEST, sill, SOUTH]);
  between(b, 'lab-wall', [west, top, NORTH], [WEST, HEIGHT, SOUTH]);
  between(
    b,
    'glass',
    [WEST - 0.18, sill - 0.02, NORTH - 0.02],
    [WEST - 0.12, top + 0.02, SOUTH + 0.02],
  );
  for (let x = WEST + 2; x < EAST; x += 4)
    between(b, 'lab-graphite', [x - 0.05, sill, SOUTH + 0.06], [x + 0.05, top, SOUTH + 0.24]);
  for (let z = NORTH + 2; z < SOUTH; z += 4)
    between(b, 'lab-graphite', [WEST - 0.24, sill, z - 0.05], [WEST - 0.06, top, z + 0.05]);
  // La fachada, con su puerta.
  const [left, right] = [DOOR.z - DOOR.width / 2, DOOR.z + DOOR.width / 2];
  between(b, 'lab-wall', [EAST, 0, NORTH], [east, HEIGHT, left]);
  between(b, 'lab-wall', [EAST, 0, right], [east, HEIGHT, SOUTH]);
  between(b, 'lab-wall', [EAST, DOOR.height, left], [east, HEIGHT, right]);
  for (const [z, way] of [
    [left, -1],
    [right, 1],
  ] as const)
    b.box(
      'lab-safety',
      [EAST + WALL / 2, DOOR.height / 2, z - way * 0.04],
      [WALL + 0.16, DOOR.height, 0.14],
    );
  b.box(
    'lab-safety',
    [EAST + WALL / 2, DOOR.height - 0.06, DOOR.z],
    [WALL + 0.14, 0.14, DOOR.width - 0.22],
  );

  // Zócalo, como el de la nave.
  const skirt = (from: Vec3, to: Vec3, trim: Vec3) => {
    between(b, 'lab-petrol', [from[0], 0, from[2]], [to[0], 1.2, to[2]]);
    between(
      b,
      'lab-safety',
      [from[0] - trim[0], 1.2, from[2] - trim[2]],
      [to[0] + trim[0], 1.25, to[2] + trim[2]],
    );
  };
  skirt([WEST + 0.1, 0, NORTH], [EAST - 0.1, 0, NORTH + 0.06], [0, 0, 0.02]);
  skirt([WEST + 0.1, 0, SOUTH - 0.06], [EAST - 0.1, 0, SOUTH], [0, 0, 0.02]);
  skirt([WEST, 0, NORTH + 0.1], [WEST + 0.06, 0, SOUTH - 0.1], [0.02, 0, 0]);
  skirt([EAST - 0.06, 0, NORTH + 0.1], [EAST, 0, left - 0.1], [0.02, 0, 0]);
  skirt([EAST - 0.06, 0, right + 0.1], [EAST, 0, SOUTH - 0.1], [0.02, 0, 0]);
}

function buildRoof(b: LevelBuilder): void {
  const eave = 0.6;
  between(
    b,
    'lab-graphite',
    [WEST - eave, HEIGHT, NORTH - eave],
    [EAST + eave, HEIGHT + 0.3, SOUTH + eave],
  );
  for (const x of FRAMES) {
    for (const z of [NORTH + 0.2, SOUTH - 0.2])
      b.box('lab-graphite', [x, HEIGHT / 2, z], [0.22, HEIGHT - 0.02, 0.24]);
    b.box('lab-graphite', [x, HEIGHT - 0.14, MIDDLE_Z], [0.16, 0.26, SOUTH - NORTH - 0.1]);
    b.box('lab-graphite', [x, HEIGHT - 1.1, MIDDLE_Z], [0.14, 0.12, SOUTH - NORTH - 0.1]);
    for (let i = 0; i * 1.05 < SOUTH - NORTH - 1.5; i++) {
      const tilt = (i % 2 ? 1 : -1) * Math.atan2(1, 0.8);
      b.box('lab-graphite', [x, HEIGHT - 0.62, NORTH + 1 + i * 1.05], [0.06, 1.25, 0.06], {
        rotation: [tilt, 0, 0],
        solid: false,
      });
    }
    // Luminarias colgadas de cada pórtico.
    for (const z of [-34.5, -29, -23.5, -18, -12, -6, -1]) {
      b.box('lab-graphite', [x + 2, HEIGHT - 1.6, z], [0.3, 0.1, 2.8], DECOR);
      b.box('lab-lamp', [x + 2, HEIGHT - 1.66, z], [0.2, 0.04, 2.7], DECOR);
      for (const along of [-1.1, 1.1])
        b.cylinder('lab-graphite', [x + 2, HEIGHT - 0.78, z + along], 0.012, 1.55, DECOR);
    }
  }
}

/** Nave de «Grandes ensayos», al oeste: lo que pide fuerza bruta. */
export function buildAnnex(b: LevelBuilder): void {
  const edge = 0.5;
  between(b, 'lab-floor', [WEST - edge, -0.5, NORTH - edge], [EAST + edge, 0, SOUTH + edge]);
  between(b, 'lab-asphalt', [EAST + edge, -0.5, APRON.from], [PATH_EDGE.west, 0, APRON.to]);
  buildWalls(b);
  buildRoof(b);
  // Paso pintado desde la puerta, que separa la prensa de lo demás.
  for (const side of [-1, 1])
    b.box(
      'lab-safety',
      [MIDDLE_X, 0.003, DOOR.z + side * 2.2],
      [EAST - WEST - 0.4, 0.008, 0.1],
      DECOR,
    );

  const face = EAST + WALL + 0.09;
  b.sign({
    text: 'GRANDES ENSAYOS',
    subtitle: 'Prensa de 2000 toneladas',
    position: [face, DOOR.height + 1.5, DOOR.z],
    rotation: [0, Math.PI / 2, 0],
    width: 7.4,
    height: 1.5,
  });
  const beside = DOOR.z + DOOR.width / 2 + 0.6;
  lightSwitch(b, 'annex', [EAST + WALL, 1.5, beside], [1, 0, 0]);
  lightSwitch(b, 'annex', [EAST, 1.5, beside], [-1, 0, 0]);
  exitLight(b, [EAST - 0.03, DOOR.height + 0.3, DOOR.z], false);
}

/** Por dónde puede ir la cámara: dentro, por la puerta y por la explanada. */
export const annexZones = (margin: number): Bounds[] => [
  {
    min: [WEST + margin, margin, NORTH + margin],
    max: [EAST - margin, HEIGHT - margin, SOUTH - margin],
  },
  {
    min: [EAST - 1, margin, DOOR.z - DOOR.width / 2 + margin],
    max: [EAST + 1, DOOR.height - margin, DOOR.z + DOOR.width / 2 - margin],
  },
  {
    min: [EAST + WALL + margin, margin, NORTH - 4],
    max: [PATH_EDGE.west + 1, 14, SOUTH + 4],
  },
];
