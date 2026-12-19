import type { Vec3 } from '@/core/math';
import { ALONG_X, box, cylinder, height, neutral, placed, polarity } from '../building';
import { choice, length, quantity } from '../params';
import { INDICATORS, SUBSTANCES } from '../substances';
import type { PartDefinition, PartParams } from '../types';

/** Lo que hay dentro de un recipiente al empezar. */
const contents = (fill: number) => [
  choice(
    'substance',
    'Contenido',
    SUBSTANCES.map(({ name }) => name),
  ),
  quantity('concentration', 'Concentración', 'mol/L', 0.5, [0.0001, 10]),
  quantity('fill', 'Lleno al empezar', '%', fill, [0, 100]),
  choice('indicator', 'Indicador', INDICATORS),
];
const recipe = ({ substance, concentration, fill, indicator }: PartParams) => ({
  substance: substance!,
  concentration: concentration!,
  fill: fill! / 100,
  indicator: indicator!,
});

/** Vaso cilíndrico, respecto a su centro. */
const vessel = ({ radius, height: h }: PartParams) => {
  const wall = radius! * 0.06;
  return { radius: radius! - wall, bottom: h! / -2 + wall, height: h! - wall };
};

/** Tubo de una bureta: ocupa la parte alta de su soporte. */
const burette = ({ radius, height: h }: PartParams) => {
  const bottom = h! * 0.02;
  return { radius: radius! * 0.92, bottom, height: h! * 0.46, tip: h! * -0.06 };
};

/**
 * Pie, columna y brazo. Lo que sujeta queda en el eje de la pieza. El pie va de `reach` a un lado
 * hasta `front` al otro.
 */
const stand = (h: number, reach: number, front: number, arm: number, thickness: number) => [
  box(reach * 1.25 + front, h * 0.03, reach * 1.1, [(front - reach * 1.25) / 2, h * -0.485, 0]),
  cylinder(thickness, h * 0.97, [-reach, h * 0.015, 0]),
  cylinder(thickness * 0.8, reach, [reach / -2, arm, 0], ALONG_X),
];

/** Sonda colgada de un soporte, con un contacto que se cierra al llegar a cierto valor. */
const probe = (
  definition: Pick<PartDefinition, 'type' | 'name' | 'keywords' | 'note'>,
  measure: 'ph' | 'temperature',
  threshold: PartDefinition['params'][number],
): PartDefinition => ({
  ...definition,
  category: 'chemistry',
  params: [height(0.5), length('reach', 'Alcance', 0.25, [0]), threshold],
  defaultMaterial: 'plastic-white',
  shapes: ({ height: h, reach }) => [
    ...stand(h!, reach!, reach! * -0.75, h! * 0.47, h! * 0.018),
    cylinder(h! * 0.018, h! * 0.8, [0, h! * 0.08, 0]),
    cylinder(h! * 0.03, h! * 0.1, [0, h! * 0.44, 0]),
  ],
  mount: 'weld',
  electrical: ({ height: h, reach }) => {
    const at = (side: number): Vec3 => [-reach!, h! * -0.46, side * reach! * 0.25];
    return { ports: [neutral(at(-1), at(1), reach! * 0.05)], model: { kind: 'sensor' } };
  },
  sensor: (params) => ({
    kind: 'mixture',
    measure,
    origin: [0, params.height! * -0.32, 0],
    threshold: params[threshold.key]!,
  }),
});

export const chemistry: readonly PartDefinition[] = [
  {
    type: 'chemistry.beaker',
    name: 'Vaso de precipitados',
    keywords: 'recipiente quimica liquido acido base reactivo',
    category: 'chemistry',
    params: [length('radius', 'Radio', 0.14, [0, 2], true), height(0.36), ...contents(40)],
    defaultMaterial: 'glass',
    shapes: (params) => {
      const { radius: r, height: h } = params;
      const inside = vessel(params);
      return [
        placed({ kind: 'tube', radius: r!, innerRadius: inside.radius, height: h! }, [0, 0, 0]),
        cylinder(inside.radius, h! - inside.height, [0, (h! - inside.height - h!) / 2, 0]),
      ];
    },
    mount: 'weld',
    chemical: (params) => ({ kind: 'vessel', interior: vessel(params), ...recipe(params) }),
    note: 'Lo que cae dentro se mezcla y reacciona. Con un indicador, el color dice si es ácido o básico.',
  },
  {
    type: 'chemistry.tube',
    name: 'Tubo de ensayo',
    keywords: 'recipiente probeta quimica liquido',
    category: 'chemistry',
    params: [length('radius', 'Radio', 0.045, [0, 2], true), height(0.4), ...contents(40)],
    defaultMaterial: 'glass',
    // Con un pie ancho, para que se tenga solo.
    shapes: (params) => {
      const { radius: r, height: h } = params;
      const inside = vessel(params);
      return [
        placed({ kind: 'tube', radius: r!, innerRadius: inside.radius, height: h! }, [0, 0, 0]),
        cylinder(r! * 2, h! - inside.height, [0, (h! - inside.height - h!) / 2, 0]),
      ];
    },
    mount: 'weld',
    chemical: (params) => ({ kind: 'vessel', interior: vessel(params), ...recipe(params) }),
  },
  {
    type: 'chemistry.burette',
    name: 'Bureta',
    keywords: 'gotero valoracion dosificador llave quimica',
    category: 'chemistry',
    params: [
      length('radius', 'Radio', 0.08, [2], true),
      height(1),
      length('reach', 'Alcance', 0.3, [0]),
      ...contents(90),
      quantity('time', 'Tarda en vaciarse', 's', 30, [1, 3600]),
      quantity('voltage', 'Tensión nominal', 'V', 12, [0.1, 1000]),
    ],
    defaultMaterial: 'glass',
    shapes: (params) => {
      const { radius: r, height: h, reach } = params;
      const inside = burette(params);
      const tube = inside.height + r! * 0.1;
      return [
        ...stand(h!, reach!, reach! * 0.65, h! * 0.3, h! * 0.012),
        placed({ kind: 'tube', radius: r!, innerRadius: inside.radius, height: tube }, [
          0,
          inside.bottom - r! * 0.1 + tube / 2,
          0,
        ]),
        cylinder(inside.radius, r! * 0.1, [0, inside.bottom - r! * 0.05, 0]),
        cylinder(r! * 0.2, inside.bottom - inside.tip, [0, (inside.bottom + inside.tip) / 2, 0]),
      ];
    },
    mount: 'weld',
    chemical: (params) => {
      const { tip, ...interior } = burette(params);
      const outlet = {
        position: [0, tip, 0] as Vec3,
        radius: params.radius! * 0.2,
        seconds: params.time!,
      };
      return { kind: 'vessel', interior, ...recipe(params), outlet };
    },
    control: { label: 'Llave', unit: '%', default: 0, min: 0, max: 100, step: 5 },
    handle: ({ radius: r, height: h }) => ({
      shapes: [box(r! * 1.2, r! * 0.3, r! * 0.3, [0, 0, 0])],
      pivot: [0, h! * -0.02, r! * 0.3],
      axis: [0, 0, 1],
      from: 0,
      to: Math.PI / 2,
    }),
    electrical: ({ height: h, reach, voltage }) => {
      const at = (side: number): Vec3 => [-reach!, h! * -0.46, side * reach! * 0.25];
      return {
        ports: [polarity(at(1), at(-1), reach! * 0.05)],
        model: { kind: 'resistor', resistance: voltage! ** 2 / 10, power: 10 },
      };
    },
    supply: ({ voltage }) => voltage!,
    note: 'Deja caer su contenido en lo que tenga debajo: coloca un vaso sobre su pie. Abre la llave aquí o, a pie, con la rueda. Con cables, además necesita corriente: así se puede automatizar.',
  },
  {
    type: 'chemistry.heater',
    name: 'Placa calefactora',
    keywords: 'calentar hervir resistencia hornillo temperatura',
    category: 'chemistry',
    params: [
      length('radius', 'Radio', 0.17, [0, 2], true),
      height(0.1),
      quantity('power', 'Potencia', 'W', 1500, [1, 100_000]),
      quantity('voltage', 'Tensión nominal', 'V', 230, [0.1, 1000]),
    ],
    defaultMaterial: 'steel',
    shapes: ({ radius: r, height: h }) => [
      box(r! * 2.2, h! * 0.8, r! * 2.2, [0, h! * -0.1, 0]),
      cylinder(r!, h! * 0.2, [0, h! * 0.4, 0]),
    ],
    mount: 'weld',
    chemical: ({ height: h }) => ({ kind: 'heater', top: [0, h! / 2, 0] }),
    electrical: ({ radius: r, height: h, power, voltage }) => {
      const at = (side: number): Vec3 => [side * r! * 0.4, h! * 0.3, r! * 1.04];
      return {
        ports: [polarity(at(1), at(-1), r! * 0.06)],
        model: { kind: 'resistor', resistance: voltage! ** 2 / power!, power: power! },
      };
    },
    note: 'Calienta el recipiente que tenga encima. De serie es de 230 V y se puede enchufar directamente. Cuanto más líquido, más tarda.',
  },
  probe(
    {
      type: 'chemistry.ph-probe',
      name: 'Sonda de pH',
      keywords: 'medidor phmetro acidez sensor',
      note: 'Ponla con la punta dentro de un recipiente. Conduce cuando el pH llega al elegido.',
    },
    'ph',
    quantity('ph', 'Conduce desde pH', '', 7, [0, 14]),
  ),
  probe(
    {
      type: 'chemistry.thermostat',
      name: 'Termostato',
      keywords: 'termometro temperatura sonda sensor',
      note: 'Ponlo con la punta dentro de un recipiente. Conduce cuando llega a la temperatura elegida.',
    },
    'temperature',
    quantity('temperature', 'Conduce desde', '°C', 60, [0, 100]),
  ),
];
