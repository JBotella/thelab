import { lerp } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import type { Profile, ShellRing } from '@/core/shell';
import { cylinder, height, openCylinder, openVessel, placed } from '../building';
import { length } from '../params';
import type { Interior, ParamSpec, PartParams } from '../types';

type Point = Profile[number];

const between = (a: Point, b: Point, t: number): Point => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
];

/** Curva que va de `a` a `b` sin llegar a la esquina. */
const bend = (a: Point, corner: Point, b: Point, steps: number): Point[] =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    return between(between(a, corner, t), between(corner, b, t), t);
  });

/** Pared fina alrededor de un contorno, con su fondo y un borde en la boca. */
function blown(profile: Profile, wall: number): { shapes: PlacedShape[]; interior: Interior } {
  const top = profile.at(-1)![1];
  const bottom = (top + wall) / -2 + wall;
  const ring = ([radius, y]: Point, extra = 0): ShellRing => ({
    y: bottom + y,
    inner: radius,
    outer: radius + wall + extra,
  });
  const base = profile[0]![0];
  const neck = profile.at(-1)![0];
  const lip = wall * 0.8;
  const rings = [
    ring([base, -wall]),
    ...profile.slice(0, -1).map((point) => ring(point)),
    ring([neck, top - lip * 2]),
    ring([neck, top - lip], lip),
    ring([neck, top], lip),
  ];
  return {
    shapes: [
      placed({ kind: 'shell', rings }, [0, 0, 0]),
      cylinder(base, wall, [0, bottom - wall / 2, 0]),
    ],
    interior: { bottom, profile },
  };
}

/** Medidas comunes, con una boca que nunca es más ancha que el cuerpo. */
function measures({ radius, height: h, neck }: PartParams) {
  const mouth = Math.min(neck!, radius! * 0.85);
  const wall = Math.min(radius! * 0.05, mouth * 0.2, h! * 0.05);
  return { wall, body: radius! - wall, mouth: mouth - wall, top: h! - wall };
}

/** Cónico, de base ancha. */
function erlenmeyer(params: PartParams) {
  const { wall, body, mouth, top } = measures(params);
  const foot: Point = [body, top * 0.05];
  const shoulder: Point = [mouth, top * 0.68];
  return blown(
    [
      [body * 0.93, 0],
      [body * 0.985, top * 0.015],
      foot,
      ...bend(between(foot, shoulder, 0.85), shoulder, [mouth, top * 0.78], 3),
      [mouth, top],
    ],
    wall,
  );
}

/** Ángulo, desde el centro de la bola, al que se corta para que se tenga de pie. */
const CUT = 0.95;

/** Una bola con el fondo plano y el cuello largo. */
function florence(params: PartParams) {
  const { wall, body, mouth, top } = measures(params);
  const tall = Math.min(body, top * 0.36);
  const center = tall * Math.sin(CUT);
  // La bola acaba algo antes del cuello, para unirse a él con una curva.
  const end = Math.acos(Math.min((mouth * 1.35) / body, 1));
  const ball = Array.from({ length: 9 }, (_, i): Point => {
    const angle = lerp(-CUT, end, i / 8);
    return [body * Math.cos(angle), center + tall * Math.sin(angle)];
  });
  const join = center + tall * Math.sin(Math.acos(mouth / body));
  return blown(
    [
      ...ball.slice(0, -1),
      ...bend(ball.at(-1)!, [mouth, join], [mouth, lerp(join, top, 0.15)], 2),
      [mouth, top],
    ],
    wall,
  );
}

const cylinderWall = ({ radius }: PartParams) => radius! * 0.06;
/** Vaso recto; con `foot`, sobre un pie más ancho. */
const straight = (foot: boolean) => (params: PartParams) => {
  const { radius, height: h } = params;
  const wall = cylinderWall(params);
  const [side, floor] = openVessel(radius!, h!, wall);
  return {
    shapes: [side!, foot ? cylinder(radius! * 2, wall, floor!.position) : floor!],
    interior: openCylinder(radius!, h!, wall),
  };
};

export interface Glass {
  readonly params: readonly ParamSpec[];
  readonly build: (params: PartParams) => {
    readonly shapes: readonly PlacedShape[];
    readonly interior: Interior;
  };
}

const size = (radius: number, tall: number) => [
  length('radius', 'Radio', radius, [0, 2], true),
  height(tall),
];
const neck = (radius: number) => length('neck', 'Radio de la boca', radius, [], true);

/** Forma de cada recipiente de vidrio. */
export const GLASS = {
  beaker: { params: size(0.14, 0.36), build: straight(false) },
  tube: { params: size(0.045, 0.4), build: straight(true) },
  tub: { params: size(0.35, 0.35), build: straight(false) },
  erlenmeyer: { params: [...size(0.17, 0.42), neck(0.055)], build: erlenmeyer },
  florence: { params: [...size(0.15, 0.46), neck(0.045)], build: florence },
} satisfies Record<string, Glass>;
