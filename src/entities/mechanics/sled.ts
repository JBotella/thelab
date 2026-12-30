import { IDENTITY, quatFromEuler, type Vec3 } from '@/core/math';
import type { Point2 } from '@/core/outline';
import type { PlacedShape, Shape } from '@/core/shapes';
import { length } from '../params';
import type { PartDefinition, VehicleWheel } from '../types';

/** Una vía de pruebas, recta y a lo largo de +Z. En m. */
export interface Rail {
  readonly x: number;
  readonly length: number;
  /** m del final en los que frena sola. */
  readonly braking: number;
  /** Los cohetes de la vagoneta que pone su botón: con más vía, más empuje. */
  readonly rocket: { readonly thrust: number; readonly propellant: number };
  /** Los motores a reacción con los que se cambian. */
  readonly jet: { readonly thrust: number; readonly propellant: number };
}
/** Todas las vías, al este de la carretera. */
export const RAIL = {
  from: 60,
  /** Altura de la cara de arriba de los raíles, y lo que hay de uno a otro. */
  top: 0.3,
  gauge: 1.4,
} as const;
/** De la más cercana a la carretera a la más lejana. */
export const RAILS = [
  {
    x: 9.4,
    length: 2000,
    braking: 400,
    rocket: { thrust: 9000, propellant: 16 },
    jet: { thrust: 6000, propellant: 15 },
  },
  {
    x: 17.4,
    length: 5000,
    braking: 1000,
    rocket: { thrust: 20_000, propellant: 80 },
    jet: { thrust: 15_000, propellant: 40 },
  },
  {
    x: 25.4,
    length: 10_000,
    braking: 2500,
    rocket: { thrust: 60_000, propellant: 700 },
    jet: { thrust: 30_000, propellant: 100 },
  },
] as const satisfies readonly Rail[];
export const railEnd = ({ length: long }: Rail) => RAIL.from + long;
export const railName = ({ length: long }: Rail) => `${long / 1000} km`;
/** La vía que pasa a menos de tantos m de ahí. */
export const railNear = ([x, , z]: Vec3, reach: number): Rail | null =>
  RAILS.find(
    (rail) => Math.abs(x - rail.x) < reach && z > RAIL.from - reach && z < railEnd(rail) + reach,
  ) ?? null;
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

/**
 * Fuselaje: radio y m desde atrás, para un tamaño de 1. El morro es una ojiva, que abre el aire poco
 * a poco, y la cola se cierra un poco.
 */
const HULL = { radius: 0.115, long: 0.55, nose: 0.34, at: [0, 0.075, 0.05] as Vec3 } as const;
export const hullProfile = (from = 0): Point2[] => {
  const { radius, long, nose } = HULL;
  const straight = long - nose;
  const curve = Array.from({ length: 13 }, (_, i): Point2 => {
    const t = i / 12;
    return [radius * (1 - t ** 1.9), straight + nose * t];
  });
  return [[radius * 0.86, 0] as Point2, [radius, 0.05] as Point2, ...curve].filter(
    ([, y]) => y >= from,
  );
};
export const HULL_AT = HULL.at;
/** Tumbado: lo que era +Y mira hacia delante. */
const FORWARD = quatFromEuler(-Math.PI / 2, 0, 0);
const BACKWARD = quatFromEuler(Math.PI / 2, 0, 0);

/** Fuselaje en ojiva sobre una panza en punta, y detrás una plataforma entre dos aletas. */
function sledShapes(s: number): PlacedShape[] {
  const placed = (shape: Shape, position: Vec3, rotation = IDENTITY): PlacedShape => ({
    shape,
    position: position.map((n) => n * s) as unknown as Vec3,
    rotation,
  });
  const box = (width: number, height: number, depth: number, position: Vec3) =>
    placed({ kind: 'box', width: width * s, height: height * s, depth: depth * s }, position);
  const sized = (points: readonly Point2[]) => points.map(([a, b]): Point2 => [a * s, b * s]);
  const sides = [-1, 1] as const;
  return [
    placed({ kind: 'revolution', outline: sized([[0, 0], ...hullProfile()]) }, HULL.at, FORWARD),
    // Panza plana, que es también la plataforma.
    placed(
      {
        kind: 'extrusion',
        outline: sized([
          [0.02, -0.49],
          [0.25, -0.08],
          [0.25, 0.45],
          [-0.25, 0.45],
          [-0.25, -0.08],
          [-0.02, -0.49],
        ]),
        holes: [],
        height: 0.02 * s,
      },
      [0, -0.028, 0],
    ),
    // Carenado detrás de la cabeza: el aire se cierra sin remolinos.
    placed({ kind: 'cone', radius: 0.07 * s, height: 0.36 * s }, [0, 0.245, 0.18], BACKWARD),
    box(0.03, 0.09, 0.05, [0, 0.2, 0.045]),
    // Carenados de las ruedas, en punta por los dos lados.
    ...sides.map((side) =>
      placed(
        {
          kind: 'extrusion',
          outline: sized([
            [0, -0.49],
            [0.022, -0.4],
            [0.022, 0.4],
            [0, 0.49],
            [-0.022, 0.4],
            [-0.022, -0.4],
          ]),
          holes: [],
          height: 0.06 * s,
        },
        [side * HALF_GAUGE, -0.052, 0],
      ),
    ),
    // Aletas en flecha.
    ...sides.map((side) =>
      placed(
        { kind: 'wedge', width: 0.01 * s, height: 0.24 * s, depth: 0.26 * s },
        [side * 0.243, 0.1, 0.32],
        quatFromEuler(0, Math.PI, 0),
      ),
    ),
    // Largueros, ejes, y las zapatas que abrazan los raíles por dentro.
    ...sides.map((side) => box(0.04, 0.03, 0.8, [side * 0.18, -0.05, 0.03])),
    ...[-0.33, 0.33].map((z) => box(0.5, 0.025, 0.025, [0, AXLE, z])),
    ...[-0.33, 0.33].flatMap((z) =>
      sides.map((side) => box(0.018, 0.08, 0.06, [side * 0.238, -0.145, z])),
    ),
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
