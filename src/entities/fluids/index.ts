import type { Vec3 } from '@/core/math';
import {
  ALONG_X,
  box,
  cylinder,
  depth,
  height,
  neutral,
  placed,
  polarity,
  terminal,
  width,
} from '../building';
import { length, quantity } from '../params';
import type { PartDefinition, PartParams, Terminal } from '../types';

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

/** Interior de un depósito, respecto a su centro. */
export function tankInterior({ radius, height: h }: PartParams) {
  const wall = Math.min(0.02, radius! * 0.06);
  return { wall, radius: radius! - wall, bottom: h! / -2 + wall, height: h! - wall };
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
      const inside = tankInterior(params);
      return [
        placed({ kind: 'tube', radius: r!, innerRadius: inside.radius, height: h! }, [0, 0, 0]),
        cylinder(inside.radius, inside.wall, [0, (inside.wall - h!) / 2, 0]),
      ];
    },
    mount: 'weld',
    hydraulic: (params) => {
      const { radius: r, height: h, fill } = params;
      const inside = tankInterior(params);
      const size = Math.min(0.035, r! * 0.15, h! * 0.08);
      const top = h! / 2 - size * 2;
      return {
        mouths: [
          mouth('abajo', 'abajo', [r!, inside.bottom + size, 0], size, EAST),
          mouth('arriba', 'arriba', [-r!, top, 0], size, WEST),
        ],
        base: [0, inside.bottom, 0],
        model: {
          kind: 'tank',
          area: circle(inside.radius),
          height: inside.height,
          fill: fill! / 100,
          levels: [0, top - inside.bottom],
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
    note: 'Abierto por arriba: también se llena con lo que caiga dentro. Sus bornes son los de un flotador, que conduce cuando el agua llega a su altura.',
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
    note: 'Da toda el agua que se le pida, como la red. Ciérrale el paso con una válvula.',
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
    note: 'Sin cables funciona sola. Con cables depende de la tensión: de serie es de 230 V y se puede enchufar directamente. Parada, deja pasar el agua que cae sola en su sentido.',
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
    note: 'Con la palanca a lo largo está abierta; atravesada, cerrada. A pie, con la rueda.',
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
    note: 'Se abre con corriente y se cierra sin ella.',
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
    note: 'Solo deja pasar el agua hacia donde apunta el cono.',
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
    note: 'El agua cae por la punta. Si debajo hay un depósito, lo llena.',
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
    note: 'Lo que se le ponga encima queda montado en su vástago: sube al entrar agua por abajo y baja al entrar por arriba. Con 3 bar levanta unos 600 kg.',
  },
];
