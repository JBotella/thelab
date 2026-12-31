import { add, clamp, rotationBetween, scale, subtract, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';

/**
 * El cuerpo del maniquí: de pie mira a +Z, y sentado, a −Z. Todo va en m de uno de 1,75 m, con el suelo a
 * y = 0; los de otra talla son este mismo, más grande o más pequeño.
 */
export const REAL = 1.75;
/** kg/m³, como el agua: por eso frena las balas como un cuerpo. */
export const GEL_DENSITY = 1030;

export const PARTS = [
  'la cabeza',
  'el pecho',
  'el vientre',
  'el brazo izquierdo',
  'el antebrazo izquierdo',
  'el brazo derecho',
  'el antebrazo derecho',
  'el muslo izquierdo',
  'la pierna izquierda',
  'el muslo derecho',
  'la pierna derecha',
] as const;
const [HEAD, CHEST, BELLY] = [0, 1, 2];

interface Bone {
  readonly part: number;
  readonly a: Vec3;
  readonly b: Vec3;
  readonly ra: number;
  readonly rb: number;
  /** m en los que se funde con lo de al lado. */
  readonly blend: number;
}
const bone = (part: number, a: Vec3, b: Vec3, ra: number, rb = ra, blend = 0.035): Bone => ({
  part,
  a,
  b,
  ra,
  rb,
  blend,
});
/** Las posturas; el orden se guarda en las partidas. */
export const POSTURES = ['De pie', 'Sentado'] as const;
const SEATED = 1;
/** m que baja al sentarse: con las piernas estiradas, cabe en cualquier sitio plano. */
const SITS = 0.86;

/** Brazo y pierna de un lado; su izquierda es +X. */
const limbs = (side: 1 | -1): Bone[] => {
  const [arm, leg] = side === 1 ? [3, 7] : [5, 9];
  const at = (x: number, y: number, z = 0): Vec3 => [side * x, y, z];
  return [
    bone(arm, at(0.185, 1.41), at(0.285, 1.14, -0.01), 0.054, 0.04, 0.03),
    bone(arm + 1, at(0.285, 1.14, -0.01), at(0.36, 0.91, 0.03), 0.041, 0.028, 0.015),
    bone(arm + 1, at(0.365, 0.89, 0.035), at(0.385, 0.8, 0.05), 0.033, 0.024, 0.015),
    bone(leg, at(0.098, 0.93), at(0.112, 0.5, 0.005), 0.088, 0.056, 0.02),
    bone(leg + 1, at(0.112, 0.5, 0.005), at(0.118, 0.33, -0.012), 0.055, 0.053, 0.015),
    bone(leg + 1, at(0.118, 0.33, -0.012), at(0.12, 0.08, -0.01), 0.052, 0.036, 0.015),
    bone(leg + 1, at(0.12, 0.04, -0.035), at(0.132, 0.026, 0.15), 0.042, 0.032, 0.015),
  ];
};
const TRUNK: readonly Bone[] = [
  bone(BELLY, [-0.072, 0.96, -0.005], [0.072, 0.96, -0.005], 0.094),
  // Los costados van de la cadera al hombro: así el torso no hace pliegues.
  ...([-1, 1] as const).flatMap((side) => [
    bone(BELLY, [side * 0.07, 0.98, -0.002], [side * 0.052, 1.13, 0], 0.09, 0.086, 0.06),
    bone(CHEST, [side * 0.052, 1.13, 0], [side * 0.082, 1.33, -0.002], 0.086, 0.094, 0.06),
    bone(CHEST, [side * 0.082, 1.33, -0.002], [side * 0.135, 1.415, -0.008], 0.092, 0.058, 0.06),
  ]),
  bone(CHEST, [0, 1.15, 0.002], [0, 1.36, 0.002], 0.09, 0.093, 0.06),
  bone(CHEST, [0, 1.36, -0.005], [0, 1.47, -0.008], 0.085, 0.055, 0.06),
  bone(HEAD, [0, 1.42, -0.005], [0, 1.56, 0], 0.056),
  bone(HEAD, [0, 1.655, -0.012], [0, 1.655, 0.008], 0.092),
  bone(HEAD, [0, 1.585, 0.03], [0, 1.6, 0.03], 0.056, 0.062),
  bone(HEAD, [0, 1.655, 0.096], [0, 1.628, 0.108], 0.008, 0.013, 0.012),
  ...([-1, 1] as const).map((side) =>
    bone(HEAD, [side * 0.09, 1.66, -0.01], [side * 0.092, 1.625, -0.006], 0.014, 0.01, 0.008),
  ),
];
/** Sentado: el tronco baja, las piernas van hacia delante y las manos quedan encima. */
const seatedLimbs = (side: 1 | -1): Bone[] => {
  const [arm, leg] = side === 1 ? [3, 7] : [5, 9];
  const at = (x: number, y: number, z: number): Vec3 => [side * x, y, z];
  return [
    bone(arm, at(0.185, 0.55, 0), at(0.275, 0.3, 0.05), 0.054, 0.04, 0.03),
    bone(arm + 1, at(0.275, 0.3, 0.05), at(0.25, 0.3, 0.3), 0.041, 0.028, 0.015),
    bone(arm + 1, at(0.25, 0.3, 0.32), at(0.24, 0.3, 0.4), 0.033, 0.024, 0.015),
    bone(leg, at(0.098, 0.088, 0.02), at(0.125, 0.17, 0.43), 0.088, 0.058, 0.02),
    bone(leg + 1, at(0.125, 0.17, 0.43), at(0.125, 0.115, 0.6), 0.056, 0.053, 0.015),
    bone(leg + 1, at(0.125, 0.115, 0.6), at(0.125, 0.045, 0.83), 0.052, 0.036, 0.015),
    bone(leg + 1, at(0.125, 0.045, 0.85), at(0.135, 0.225, 0.88), 0.04, 0.03, 0.015),
  ];
};
/** Sentado mira a −Z, como los vehículos: media vuelta. */
const turned = ([x, y, z]: Vec3): Vec3 => [-x, y, -z];
const facingAhead = (one: Bone): Bone => ({ ...one, a: turned(one.a), b: turned(one.b) });
const lowered = ({ a, b, ...rest }: Bone): Bone => ({
  ...rest,
  a: subtract(a, [0, SITS, 0]),
  b: subtract(b, [0, SITS, 0]),
});

// Se pregunta un millón de veces al dibujarlo: sin crear nada por el camino.
const toBone = ([x, y, z]: Vec3, { a, b, ra, rb }: Bone): number => {
  const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
  const long = bx * bx + by * by + bz * bz;
  const t = clamp((px * bx + py * by + pz * bz) / long, 0, 1);
  const [dx, dy, dz] = [px - bx * t, py - by * t, pz - bz * t];
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - ra - (rb - ra) * t;
};

/** m hasta la piel; negativos, por dentro. */
function skinOf(bones: readonly Bone[], sole: number, point: Vec3): number {
  let least = Infinity;
  for (const one of bones) {
    const away = toBone(point, one);
    const mix = Math.max(one.blend - Math.abs(least - away), 0) / one.blend;
    least = Math.min(least, away) - (mix * mix * one.blend) / 4;
  }
  // Las plantas de los pies son planas.
  return Math.max(least, sole - point[1]);
}

function partAt(bones: readonly Bone[], point: Vec3): number {
  let [best, least] = [0, Infinity];
  for (const one of bones) {
    const away = toBone(point, one);
    if (away < least) [best, least] = [one.part, away];
  }
  return best;
}

/** m de lado de cada cubito de gel. */
export const CELL = 0.025;

/** Un cuerpo en una postura, partido en cubitos. */
export interface Figure {
  /** Su cuadrícula: cubitos a lo ancho, alto y hondo, y la esquina en la que empieza. */
  readonly count: Vec3;
  readonly corner: Vec3;
  /** Lo que hay que sumar para pasar al de al lado en cada eje. */
  readonly stride: Vec3;
  /** Los que caen dentro del cuerpo. */
  readonly cells: readonly number[];
  readonly solid: Uint8Array;
  /** De qué parte son, a cuántos m están de la piel, y su centro. */
  readonly part: Uint8Array;
  readonly depth: Float32Array;
  readonly centers: readonly Vec3[];
  /** Lo que mide, y el punto en el que está el origen de su pieza. */
  readonly size: Vec3;
  readonly middle: Vec3;
  readonly skinAt: (point: Vec3) => number;
  /** m a la parte del cuerpo más cercana de cada clase. */
  readonly awayFrom: (point: Vec3, part: number) => number;
}

function build(bones: readonly Bone[], min: Vec3, max: Vec3): Figure {
  const skinAt = (point: Vec3) => skinOf(bones, min[1], point);
  const byPart = PARTS.map((_, part) => bones.filter((one) => one.part === part));
  const awayFrom = (point: Vec3, part: number) =>
    byPart[part]!.reduce((least, one) => Math.min(least, toBone(point, one)), Infinity);
  // Dos cubitos de margen: así ninguno del cuerpo queda en el borde.
  const corner = min.map((n) => n - CELL * 2) as unknown as Vec3;
  const count = max.map((n, i) => Math.ceil((n - corner[i]!) / CELL) + 2) as unknown as Vec3;
  const stride: Vec3 = [1, count[0], count[0] * count[1]];
  const total = count[0] * count[1] * count[2];
  const [solid, part] = [new Uint8Array(total), new Uint8Array(total)];
  const depth = new Float32Array(total);
  const [cells, centers]: [number[], Vec3[]] = [[], []];
  for (let cell = 0; cell < total; cell++) {
    const at: Vec3 = [
      corner[0] + ((cell % count[0]) + 0.5) * CELL,
      corner[1] + ((Math.floor(cell / count[0]) % count[1]) + 0.5) * CELL,
      corner[2] + (Math.floor(cell / stride[2]) + 0.5) * CELL,
    ];
    centers.push(at);
    const away = skinAt(at);
    if (away > 0) continue;
    cells.push(cell);
    solid[cell] = 1;
    depth[cell] = -away;
    part[cell] = partAt(bones, at);
  }
  const size = subtract(max, min);
  const middle = scale(add(min, max), 0.5);
  return {
    count,
    corner,
    stride,
    cells,
    solid,
    part,
    depth,
    centers,
    size,
    middle,
    skinAt,
    awayFrom,
  };
}

/** Radianes que puede girar una unión en cada eje, desde como está en su postura. */
type Range = readonly [low: number, high: number];
/** Donde se dobla el cuerpo: une la parte `a` con la `b`, que cuelga de ella. */
export interface Joint {
  readonly a: number;
  readonly b: number;
  readonly at: Vec3;
  readonly range: readonly [Range, Range, Range];
  /** La columna: atado a un asiento, se sujeta sola. */
  readonly spine?: true;
}

const NARROW: Range = [-0.15, 0.15];
const SIDEWAYS: Range = [-0.6, 0.6];
const TWIST: Range = [-0.9, 0.9];
const bothSides = (make: (side: 1 | -1, arm: number, leg: number) => Joint[]): Joint[] => [
  ...make(1, 3, 7),
  ...make(-1, 5, 9),
];
const STANDING_JOINTS: readonly Joint[] = [
  { a: BELLY, b: CHEST, at: [0, 1.14, -0.02], range: [[-0.4, 1.2], TWIST, SIDEWAYS], spine: true },
  { a: CHEST, b: HEAD, at: [0, 1.48, -0.01], range: [[-0.8, 0.9], TWIST, SIDEWAYS], spine: true },
  ...bothSides((side, arm, leg) => [
    {
      a: CHEST,
      b: arm,
      at: [side * 0.19, 1.4, 0],
      range: [
        [-2.8, 0.9],
        [-1, 1],
        [-1.6, 1.6],
      ],
    },
    { a: arm, b: arm + 1, at: [side * 0.285, 1.14, -0.01], range: [[-2.3, 0.05], TWIST, NARROW] },
    { a: BELLY, b: leg, at: [side * 0.1, 0.9, 0], range: [[-2, 0.35], SIDEWAYS, SIDEWAYS] },
    { a: leg, b: leg + 1, at: [side * 0.112, 0.5, 0], range: [[-0.05, 2.2], NARROW, NARROW] },
  ]),
];
/** Sentado ya está medio doblado, y mira hacia el otro lado: sus topes son otros. */
const SEATED_JOINTS: readonly Joint[] = [
  { a: BELLY, b: CHEST, at: [0, 0.28, 0.02], range: [[-1.2, 0.4], TWIST, SIDEWAYS], spine: true },
  { a: CHEST, b: HEAD, at: [0, 0.62, 0.01], range: [[-0.9, 0.8], TWIST, SIDEWAYS], spine: true },
  ...bothSides((side, arm, leg) => [
    {
      a: CHEST,
      b: arm,
      at: [side * -0.19, 0.54, 0],
      range: [
        [-0.9, 2.6],
        [-1, 1],
        [-1.6, 1.6],
      ],
    },
    { a: arm, b: arm + 1, at: [side * -0.275, 0.3, -0.05], range: [[-1.3, 1], TWIST, NARROW] },
    { a: BELLY, b: leg, at: [side * -0.1, 0.09, -0.04], range: [[-1.7, 0.6], SIDEWAYS, SIDEWAYS] },
    { a: leg, b: leg + 1, at: [side * -0.125, 0.17, -0.43], range: [[-1.8, 0.4], NARROW, NARROW] },
  ]),
];
export const jointsOf = (posture: number): readonly Joint[] =>
  posture === SEATED ? SEATED_JOINTS : STANDING_JOINTS;
/** La que lleva el peso: es la que sigue siendo la pieza. */
export const TRUNK_PART = BELLY;

/** La parte del cuerpo a la que pertenece un punto, de entre unas. */
export function nearestPart(body: Figure, point: Vec3, among: readonly number[]): number {
  let [best, least] = [among[0] ?? TRUNK_PART, Infinity];
  for (const part of among) {
    const away = body.awayFrom(point, part);
    if (away < least) [best, least] = [part, away];
  }
  return best;
}

const known: Figure[] = [];
/** El cuerpo en una postura. Se calcula la primera vez que hace falta. */
export function figureOf(posture: number): Figure {
  return (known[posture] ??=
    posture === SEATED
      ? build(
          [...TRUNK.map(lowered), ...seatedLimbs(1), ...seatedLimbs(-1)].map(facingAhead),
          [-0.33, 0, -0.915],
          [0.33, 0.89, 0.125],
        )
      : build([...TRUNK, ...limbs(1), ...limbs(-1)], [-0.42, 0, -0.135], [0.42, REAL, 0.185]));
}

/** De las medidas del cuerpo a las de su pieza, con el origen en medio, y al revés. */
export const toPiece = ({ middle }: Figure, point: Vec3, height: number): Vec3 =>
  scale(subtract(point, middle), height / REAL);
export const toFigure = ({ middle }: Figure, point: Vec3, height: number): Vec3 =>
  add(scale(point, REAL / height), middle);

/** kg de uno entero de esa altura. */
export const figureMass = (posture: number, height: number, density = GEL_DENSITY): number =>
  figureOf(posture).cells.length * CELL ** 3 * density * (height / REAL) ** 3;

/** Con lo que choca mientras está entero. */
export function figureShapes(posture: number, height: number): PlacedShape[] {
  const size = height / REAL;
  // Sin calcular los cubitos: se pide muchas veces al construir.
  const isSeated = posture === SEATED;
  const middle: Vec3 = isSeated ? [0, 0.445, -0.395] : [0, REAL / 2, 0.025];
  const toOwn = (point: Vec3) => scale(subtract(isSeated ? turned(point) : point, middle), size);
  const box = (width: number, tall: number, depth: number, at: Vec3): PlacedShape => ({
    shape: { kind: 'box', width: width * size, height: tall * size, depth: depth * size },
    position: toOwn(at),
    rotation: [0, 0, 0, 1],
  });
  const rod = (a: Vec3, b: Vec3, radius: number): PlacedShape => {
    const way = subtract(b, a);
    const long = Math.hypot(...way);
    return {
      shape: { kind: 'cylinder', radius: radius * size, height: long * size },
      position: toOwn(scale(add(a, b), 0.5)),
      rotation: rotationBetween([0, 1, 0], scale(isSeated ? turned(way) : way, 1 / long)),
    };
  };
  const up = isSeated ? SITS : 0;
  const trunk = [
    { ...box(0, 0, 0, [0, 1.65 - up, 0]), shape: { kind: 'sphere' as const, radius: 0.1 * size } },
    rod([0, 1.44 - up, 0], [0, 1.58 - up, 0], 0.055),
    box(0.36, 0.26, 0.2, [0, 1.335 - up, 0]),
  ];
  if (isSeated)
    return [
      ...trunk,
      box(0.32, 0.345, 0.2, [0, 0.1725, 0]),
      ...[-1, 1].flatMap((side) => [
        rod([side * 0.2, 0.55, 0], [side * 0.275, 0.3, 0.05], 0.046),
        rod([side * 0.275, 0.3, 0.05], [side * 0.24, 0.3, 0.42], 0.034),
        rod([side * 0.1, 0.09, 0.08], [side * 0.125, 0.17, 0.43], 0.07),
        rod([side * 0.125, 0.17, 0.43], [side * 0.125, 0.05, 0.83], 0.046),
        box(0.08, 0.255, 0.075, [side * 0.13, 0.1275, 0.875]),
      ]),
    ];
  return [
    ...trunk,
    box(0.32, 0.33, 0.19, [0, 1.04, 0]),
    ...[-1, 1].flatMap((side) => [
      rod([side * 0.2, 1.42, 0], [side * 0.285, 1.14, -0.01], 0.046),
      rod([side * 0.285, 1.14, -0.01], [side * 0.39, 0.78, 0.05], 0.034),
      rod([side * 0.1, 0.9, 0], [side * 0.112, 0.5, 0], 0.07),
      rod([side * 0.112, 0.5, 0], [side * 0.12, 0.06, -0.01], 0.046),
      box(0.08, 0.07, 0.26, [side * 0.127, 0.035, 0.05]),
    ]),
  ];
}
