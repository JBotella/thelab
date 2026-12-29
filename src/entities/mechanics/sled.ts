import { IDENTITY, quatFromEuler, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { length } from '../params';
import type { PartDefinition, VehicleWheel } from '../types';

/** Vía de pruebas, recta y a lo largo de +Z, al este de la carretera. En m. */
export const RAIL = {
  x: 9.4,
  from: 60,
  length: 2000,
  /** Altura de la cara de arriba de los raíles, y lo que hay de uno a otro. */
  top: 0.3,
  gauge: 1.4,
  /** m del final en los que frena sola. */
  braking: 400,
} as const;
export const RAIL_END = RAIL.from + RAIL.length;
/** Donde espera una vagoneta antes de salir. */
export const SLED_START = RAIL.from + 4;

/** Tamaño que encaja en la vía, y partes de él. */
export const SLED_SIZE = 2.6;
const HALF_GAUGE = RAIL.gauge / 2 / SLED_SIZE;
const WHEEL = 0.055;
const AXLE = -0.09;

/** m del centro de una vagoneta al suelo cuando está en la vía. */
export const sledHeight = (size: number) => RAIL.top + (WHEEL - AXLE) * size;
/** Sus ruedas caen sobre los raíles. */
export const fitsRail = (size: number) => Math.abs(size / SLED_SIZE - 1) < 0.02;

const sledWheels = (s: number): VehicleWheel[] =>
  [-0.33, 0.33].flatMap((z) =>
    [-1, 1].map((side) => ({
      at: [side * s * HALF_GAUGE, s * AXLE, s * z] as Vec3,
      radius: s * WHEEL,
      width: s * 0.024,
      steers: false,
      drives: false,
    })),
  );

/** Bastidor bajo con el asiento delante y una plataforma detrás. */
function sledShapes(s: number): PlacedShape[] {
  const box = (width: number, height: number, depth: number, position: Vec3, tilt = 0) => ({
    shape: { kind: 'box' as const, width: width * s, height: height * s, depth: depth * s },
    position: position.map((n) => n * s) as unknown as Vec3,
    rotation: tilt ? quatFromEuler(tilt, 0, 0) : IDENTITY,
  });
  const sides = [-1, 1] as const;
  return [
    // Largueros, suelo de delante y plataforma.
    ...sides.map((side) => box(0.04, 0.04, 0.9, [side * 0.18, -0.052, 0])),
    box(0.46, 0.008, 0.5, [0, -0.027, -0.17]),
    box(0.46, 0.014, 0.36, [0, -0.025, 0.27]),
    // Ejes, y las zapatas que abrazan los raíles por dentro.
    ...[-0.33, 0.33].map((z) => box(0.5, 0.025, 0.025, [0, AXLE, z])),
    ...[-0.33, 0.33].flatMap((z) =>
      sides.map((side) => box(0.018, 0.08, 0.06, [side * 0.238, -0.145, z])),
    ),
    // Morro en cuña.
    box(0.44, 0.006, 0.24, [0, 0.035, -0.36], 0.55),
    // Asiento y arco de seguridad.
    box(0.2, 0.025, 0.18, [0, 0.012, -0.07]),
    box(0.2, 0.25, 0.02, [0, 0.145, 0.03], -0.08),
    ...sides.map((side) => box(0.016, 0.38, 0.016, [side * 0.13, 0.166, 0.062])),
    box(0.276, 0.016, 0.036, [0, 0.362, 0.062]),
    ...sledWheels(s).map(({ at: position, radius, width }): PlacedShape => ({
      shape: { kind: 'cylinder', radius, height: width },
      position,
      rotation: quatFromEuler(0, 0, Math.PI / 2),
      wheel: true,
    })),
  ];
}

export const sledParts: readonly PartDefinition[] = [
  {
    type: 'vehicle.sled',
    name: 'Vagoneta',
    keywords: 'cohete rail raíles via tren trineo velocidad prueba montar conducir lanzar',
    category: 'motors',
    params: [length('size', 'Tamaño', SLED_SIZE, [0, 1, 2])],
    defaultMaterial: 'aluminium',
    shapes: ({ size: s }) => sledShapes(s!),
    mass: ({ size: s }) => 250 * (s! / SLED_SIZE) ** 3,
    vehicle: ({ size: s }) => ({
      wheels: sledWheels(s!),
      seat: [0, s! * 0.29, s! * -0.09],
      deck: { at: [0, s! * -0.018, s! * 0.27], width: s! * 0.46, depth: s! * 0.36 },
      roof: [0, s! * -0.018, s! * 0.27],
      onRails: true,
    }),
  },
];
