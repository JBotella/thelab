import type { Vec3 } from '@/core/math';
import {
  ALONG_X,
  box,
  cylinder,
  depth,
  height,
  neutral,
  openCylinder,
  openVessel,
  placed,
  polarity,
  terminal,
  width,
} from '../building';
import { length, quantity } from '../params';
import type { Interior, PartDefinition, PartParams, Terminal } from '../types';

const BAR = 1e5;
const LITRE = 1e-3;
const EAST: Vec3 = [1, 0, 0];
const WEST: Vec3 = [-1, 0, 0];

const circle = (radius: number) => Math.PI * radius ** 2;
const mouth = (
  id: string,
  name: string,
  position: Vec3,
  size: number,
  direction: Vec3,
): Terminal => ({ ...terminal(id, name, position, size), direction });

/** Pieza intercalada en una tubería: entra por −X y sale por +X. */
const inline = (half: number, size: number, y = 0): readonly Terminal[] => [
  mouth('a', 'entrada', [-half, y, 0], size, WEST),
  mouth('b', 'salida', [half, y, 0], size, EAST),
];
const bore = length('radius', 'Radio', 0.04, [1, 2], true);
const inlineLength = length('length', 'Largo', 0.2, [0]);

/** Grosor de las paredes de un depósito. */
const tankWall = ({ radius }: PartParams) => Math.min(0.02, radius! * 0.06);

const isBox = (params: PartParams) => params.width !== undefined;
/** Grosor de las paredes de una piscina; un casco lo elige el jugador. */
const boxWall = ({ wall, height }: PartParams) =>
  wall === undefined ? Math.min(0.03, height! * 0.1) : wall / 1000;

function boxInterior(params: PartParams): Interior {
  const wall = boxWall(params);
  const rect = { width: params.width! - wall * 2, depth: params.depth! - wall * 2 };
  const radius = Math.sqrt((rect.width * rect.depth) / Math.PI);
  return { ...openCylinder(radius + wall, params.height!, wall), rect };
}

/** Suelo y cuatro paredes. */
function openBox(params: PartParams) {
  const { width: w, height: h, depth: d } = params;
  const wall = boxWall(params);
  const tall = h! - wall;
  return [
    box(w!, wall, d!, [0, (wall - h!) / 2, 0]),
    ...[-1, 1].flatMap((side) => [
      box(w!, tall, wall, [0, wall / 2, (side * (d! - wall)) / 2]),
      box(wall, tall, d! - wall * 2, [(side * (w! - wall)) / 2, wall / 2, 0]),
    ]),
  ];
}

export function tankInterior(params: PartParams): Interior {
  if (isBox(params)) return boxInterior(params);
  return openCylinder(params.radius!, params.height!, tankWall(params));
}

/** Partes de un cilindro hidráulico, de abajo arriba. */
export function cylinderParts({ radius, stroke }: PartParams) {
  const base = radius! * 0.3;
  const barrel = stroke! + radius!;
  return { base, barrel, half: (barrel + base) / 2, rod: radius! * 0.45 };
}

export const fluids: readonly PartDefinition[] = [
  {
    type: 'fluid.tank',
    name: 'Depósito',
    keywords: 'tanque agua cuba flotador nivel',
    category: 'fluids',
    params: [
      length('radius', 'Radio', 0.3, [0, 2], true),
      height(0.9),
      quantity('fill', 'Agua al empezar', '%', 50, [0, 100]),
      quantity('float', 'Altura del flotador', '%', 80, [0, 100]),
    ],
    defaultMaterial: 'acrylic',
    shapes: (params) => {
      const { radius: r, height: h } = params;
      return openVessel(r!, h!, tankWall(params));
    },
    mount: 'weld',
    hydraulic: (params) => {
      const { radius: r, height: h, fill } = params;
      const wall = tankWall(params);
      const bottom = h! / -2 + wall;
      const size = Math.min(0.035, r! * 0.15, h! * 0.08);
      const top = h! / 2 - size * 2;
      return {
        mouths: [
          mouth('abajo', 'abajo', [r!, bottom + size, 0], size, EAST),
          mouth('arriba', 'arriba', [-r!, top, 0], size, WEST),
        ],
        base: [0, bottom, 0],
        model: {
          kind: 'tank',
          area: circle(r! - wall),
          height: h! - wall,
          fill: fill! / 100,
          levels: [0, top - bottom],
        },
      };
    },
    // El flotador es un contacto que se cierra al llegar el agua a su altura.
    electrical: ({ radius: r, height: h }) => {
      const size = Math.min(0.014, r! * 0.06);
      return {
        ports: [neutral([-size * 1.6, h! / 2, r!], [size * 1.6, h! / 2, r!], size)],
        model: { kind: 'sensor' },
      };
    },
    sensor: ({ float }) => ({ kind: 'level', threshold: float! / 100 }),
  },
  {
    type: 'fluid.pool',
    name: 'Piscina',
    keywords: 'flotar flotacion hundir arquimedes empuje acuario estanque agua',
    category: 'fluids',
    params: [
      width(2.4),
      height(1),
      depth(1.4),
      quantity('fill', 'Agua al empezar', '%', 80, [0, 100]),
    ],
    defaultMaterial: 'acrylic',
    shapes: openBox,
    mount: 'weld',
    hydraulic: (params) => {
      const { width: w, height: h, fill } = params;
      const { bottom, rect } = boxInterior(params);
      const size = Math.min(0.035, h! * 0.08);
      const top = h! / 2 - size * 2;
      return {
        mouths: [
          mouth('abajo', 'abajo', [w! / 2, bottom + size, 0], size, EAST),
          mouth('arriba', 'arriba', [w! / -2, top, 0], size, WEST),
        ],
        base: [0, bottom, 0],
        model: {
          kind: 'tank',
          area: rect!.width * rect!.depth,
          height: h! / 2 - bottom,
          fill: fill! / 100,
          levels: [0, top - bottom],
        },
      };
    },
  },
  {
    type: 'fluid.hull',
    name: 'Casco de barco',
    keywords: 'barca bote barcaza flotar flotacion arquimedes navegar carga',
    category: 'fluids',
    params: [
      width(1),
      height(0.35),
      depth(0.6),
      quantity('wall', 'Grosor de la chapa', 'mm', 5, [1, 200]),
      quantity('fill', 'Agua dentro al empezar', '%', 0, [0, 100]),
    ],
    defaultMaterial: 'steel',
    shapes: openBox,
    hydraulic: (params) => {
      const { bottom, rect } = boxInterior(params);
      return {
        mouths: [],
        base: [0, bottom, 0],
        model: {
          kind: 'tank',
          area: rect!.width * rect!.depth,
          height: params.height! / 2 - bottom,
          fill: params.fill! / 100,
          levels: [],
        },
      };
    },
  },
  {
    type: 'fluid.main',
    name: 'Toma de agua',
    keywords: 'red grifo suministro',
    category: 'fluids',
    params: [
      width(0.2),
      height(0.12),
      depth(0.2),
      quantity('pressure', 'Presión', 'bar', 3, [0.1, 1000]),
    ],
    defaultMaterial: 'steel',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h! * 0.25, d!, [0, h! * -0.375, 0]),
      cylinder(Math.min(w!, d!) * 0.2, h! * 0.75, [0, h! * 0.125, 0]),
    ],
    mount: 'weld',
    hydraulic: ({ width: w, height: h, depth: d, pressure }) => {
      const size = Math.min(w!, d!) * 0.175;
      return {
        mouths: [mouth('a', 'salida', [0, h! / 2, 0], size, [0, 1, 0])],
        model: { kind: 'main', pressure: pressure! * BAR, area: circle(size) },
      };
    },
  },
  {
    type: 'fluid.pump',
    name: 'Bomba',
    keywords: 'agua hidraulica impulsion centrifuga',
    category: 'fluids',
    params: [
      width(0.36),
      height(0.22),
      depth(0.2),
      quantity('pressure', 'Presión máxima', 'bar', 3, [0.01, 1000]),
      quantity('flow', 'Caudal máximo', 'L/s', 5, [0.001, 1000]),
      quantity('voltage', 'Tensión nominal', 'V', 230, [0.1, 1000]),
    ],
    defaultMaterial: 'plastic',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w! * 0.8, h! * 0.12, d!, [0, h! * -0.44, 0]),
      cylinder(h! * 0.36, w! * 0.6, [0, h! * 0.02, 0], ALONG_X),
      cylinder(h! * 0.16, w! * 0.98, [0, h! * 0.02, 0], ALONG_X),
      box(w! * 0.3, h! * 0.2, d! * 0.5, [0, h! * 0.4, 0]),
    ],
    mount: 'weld',
    hydraulic: ({ width: w, height: h, pressure, flow }) => ({
      mouths: inline(w! / 2, h! * 0.16, h! * 0.02),
      model: { kind: 'pump', pressure: pressure! * BAR, flow: flow! * LITRE },
    }),
    electrical: ({ width: w, height: h, depth: d, pressure, flow, voltage }) => {
      // Lo que entrega como mucho, con un rendimiento del 60 %.
      const power = (0.385 * pressure! * BAR * flow! * LITRE) / 0.6;
      const at = (side: number): Vec3 => [side * w! * 0.08, h! * 0.5, d! * 0.1];
      return {
        ports: [polarity(at(1), at(-1), w! * 0.03)],
        model: { kind: 'resistor', resistance: voltage! ** 2 / power, power },
      };
    },
    supply: ({ voltage }) => voltage!,
  },
  {
    type: 'fluid.valve',
    name: 'Válvula',
    keywords: 'llave paso grifo regulador caudal',
    category: 'fluids',
    params: [bore, inlineLength],
    defaultMaterial: 'copper',
    shapes: ({ radius: r, length: l }) => [
      cylinder(r!, l! * 0.98, [0, 0, 0], ALONG_X),
      cylinder(r! * 1.35, l! * 0.4, [0, 0, 0], ALONG_X),
      cylinder(r! * 0.35, r! * 1.2, [0, r! * 1.6, 0]),
    ],
    hydraulic: ({ radius: r, length: l }) => ({
      mouths: inline(l! / 2, r! * 0.95),
      model: { kind: 'valve', area: circle(r! * 0.9), electric: false },
    }),
    control: { label: 'Apertura', unit: '%', default: 100, min: 0, max: 100, step: 5 },
    handle: ({ radius: r, length: l }) => ({
      shapes: [box(l! * 0.6, r! * 0.35, r! * 0.7, [l! * 0.2, 0, 0])],
      pivot: [0, r! * 2.3, 0],
      axis: [0, 1, 0],
      from: Math.PI / 2,
      to: 0,
    }),
  },
  {
    type: 'fluid.solenoid',
    name: 'Electroválvula',
    keywords: 'valvula electrica llave automatica',
    category: 'fluids',
    params: [bore, inlineLength, quantity('voltage', 'Tensión nominal', 'V', 12, [0.1, 1000])],
    defaultMaterial: 'copper',
    shapes: ({ radius: r, length: l }) => [
      cylinder(r!, l! * 0.98, [0, 0, 0], ALONG_X),
      box(l! * 0.5, r! * 2, r! * 2, [0, r! * 1.6, 0]),
    ],
    hydraulic: ({ radius: r, length: l }) => ({
      mouths: inline(l! / 2, r! * 0.95),
      model: { kind: 'valve', area: circle(r! * 0.9), electric: true },
    }),
    electrical: ({ radius: r, length: l, voltage }) => ({
      ports: [neutral([l! * -0.14, r! * 2.6, 0], [l! * 0.14, r! * 2.6, 0], r! * 0.2)],
      model: { kind: 'resistor', resistance: voltage! ** 2 / 10, power: 10 },
    }),
    supply: ({ voltage }) => voltage!,
  },
  {
    type: 'fluid.check',
    name: 'Válvula antirretorno',
    keywords: 'retencion sentido unico',
    category: 'fluids',
    params: [bore, inlineLength],
    defaultMaterial: 'copper',
    // El cono señala hacia donde deja pasar el agua: +X.
    shapes: ({ radius: r, length: l }) => [
      cylinder(r!, l! * 0.98, [0, 0, 0], ALONG_X),
      placed(
        { kind: 'cone', radius: r! * 1.6, height: l! * 0.5 },
        [0, 0, 0],
        [0, 0, -Math.SQRT1_2, Math.SQRT1_2],
      ),
    ],
    hydraulic: ({ radius: r, length: l }) => ({
      mouths: inline(l! / 2, r! * 0.95),
      model: { kind: 'check', area: circle(r! * 0.9) },
    }),
  },
  {
    type: 'fluid.spout',
    name: 'Caño',
    keywords: 'grifo fuente salida chorro',
    category: 'fluids',
    params: [
      length('radius', 'Radio', 0.03, [], true),
      height(1.3),
      length('reach', 'Alcance', 0.4, [0]),
    ],
    defaultMaterial: 'steel',
    shapes: ({ radius: r, height: h, reach }) => [
      cylinder(r! * 3, h! * 0.02, [0, h! * -0.49, 0]),
      cylinder(r!, h! - r!, [0, r! / -2, 0]),
      cylinder(r!, reach! + r!, [reach! / 2, h! / 2 - r!, 0], ALONG_X),
      cylinder(r!, r! * 3, [reach!, h! / 2 - r! * 2, 0]),
    ],
    mount: 'weld',
    hydraulic: ({ radius: r, height: h, reach }) => ({
      mouths: [mouth('a', 'entrada', [-r!, h! * -0.4, 0], r!, WEST)],
      base: [reach!, h! / 2 - r! * 3.5, 0],
      model: { kind: 'spout', area: circle(r! * 0.8) },
    }),
  },
  {
    type: 'fluid.turbine',
    name: 'Turbina',
    keywords: 'hidraulica central generador molino agua giro francis presa',
    category: 'fluids',
    params: [
      length('radius', 'Radio', 0.25, [0, 2], true),
      height(0.24),
      quantity('turn', 'Agua por vuelta', 'L', 2, [0.001, 10_000]),
    ],
    defaultMaterial: 'steel',
    shapes: ({ radius: r, height: h }) => {
      const pipe = Math.min(r! * 0.25, h! * 0.24);
      const y = h! * -0.12;
      return [
        cylinder(r! * 0.8, h! * 0.1, [0, h! * -0.45, 0]),
        cylinder(r!, h! * 0.56, [0, y, 0]),
        cylinder(r! * 0.6, h! * 0.16, [0, h! * 0.24, 0]),
        // Pernos de la tapa.
        ...Array.from({ length: 8 }, (_, i) => {
          const angle = ((i + 0.5) / 8) * 2 * Math.PI;
          const at = [Math.cos(angle) * r! * 0.82, h! * 0.18, Math.sin(angle) * r! * 0.82] as const;
          return cylinder(r! * 0.06, h! * 0.06, at);
        }),
        // La entrada llega de lado, para empujar los álabes.
        cylinder(pipe, r! * 1.15, [r! * -0.575, y, r! * -0.72], ALONG_X),
        cylinder(pipe, r! * 1.15, [r! * 0.575, y, r! * 0.72], ALONG_X),
        cylinder(Math.min(0.045, r! * 0.2), h! * 0.18, [0, h! * 0.41, 0]),
      ];
    },
    mount: 'weld',
    spindle: { joint: 'hinge', seat: ({ height: h }) => h! * 0.34 },
    hydraulic: ({ radius: r, height: h, turn }) => {
      const size = Math.min(r! * 0.25, h! * 0.24) * 0.8;
      const y = h! * -0.12;
      return {
        mouths: [
          mouth('a', 'entrada', [r! * -1.15, y, r! * -0.72], size, WEST),
          mouth('b', 'salida', [r! * 1.15, y, r! * 0.72], size, EAST),
        ],
        model: {
          kind: 'turbine',
          displacement: (turn! * LITRE) / (2 * Math.PI),
          area: circle(size),
        },
      };
    },
  },
  {
    type: 'fluid.cylinder',
    name: 'Cilindro hidráulico',
    keywords: 'piston gato elevador prensa actuador',
    category: 'fluids',
    params: [length('radius', 'Radio', 0.1, [0, 2], true), length('stroke', 'Recorrido', 0.5, [1])],
    defaultMaterial: 'plastic',
    shapes: (params) => {
      const { radius: r } = params;
      const { base, barrel, half } = cylinderParts(params);
      return [
        box(r! * 2.6, base, r! * 2.6, [0, base / 2 - half, 0]),
        cylinder(r!, barrel, [0, base / 2, 0]),
        cylinder(r! * 1.1, r! * 0.3, [0, half - r! * 0.15, 0]),
      ];
    },
    mount: 'weld',
    // Lo montado queda algo separado, sobre la punta del vástago.
    spindle: {
      joint: 'slider',
      seat: (params) => cylinderParts(params).half + params.radius! * 0.15,
    },
    hydraulic: (params) => {
      const { radius: r, stroke } = params;
      const { half } = cylinderParts(params);
      return {
        mouths: [
          mouth('a', 'sube', [r!, r! * 0.75 - half, 0], r! * 0.3, EAST),
          mouth('b', 'baja', [r!, half - r! * 0.75, 0], r! * 0.3, EAST),
        ],
        base: [0, 0, 0],
        model: { kind: 'cylinder', area: circle(r! * 0.8), stroke: stroke! },
      };
    },
  },
];
