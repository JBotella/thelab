import {
  ALONG_X,
  backwards,
  box,
  cylinder,
  depth,
  height,
  openCylinder,
  openVessel,
  polarity,
  width,
} from '../building';
import { choice, length, quantity } from '../params';
import type { PartDefinition, PartParams } from '../types';

/** Gases del soplete: °C de su llama, y si lleva su propio oxígeno. */
/** `focus`: en qué parte del ancho de la llama se concentra el calor. */
const GASES = [
  { name: 'Propano con aire', celsius: 1950, needsAir: true, focus: 0.9 },
  { name: 'Acetileno con oxígeno', celsius: 3100, needsAir: false, focus: 0.4 },
] as const;

const wallOf = ({ width: w, height: h, depth: d }: PartParams) => Math.min(w!, h!, d!) * 0.18;

/** Horno de laboratorio: una cámara de fibra aislante, abierta por delante, y su puerta. */
export const furnace: PartDefinition = {
  type: 'chemistry.furnace',
  name: 'Horno de mufla',
  keywords: 'calentar rojo vivo temperatura resistencia fundir ceramica forja',
  category: 'chemistry',
  params: [
    width(0.44),
    height(0.42),
    depth(0.44),
    { ...quantity('target', 'Temperatura elegida', '°C', 1000, [50, 1200]), ceiling: 3000 },
    { ...quantity('power', 'Potencia', 'W', 3000, [1, 100_000]), ceiling: 1_000_000 },
    quantity('voltage', 'Tensión nominal', 'V', 230, [0.1, 1000]),
  ],
  defaultMaterial: 'plastic-white',
  shapes: (params) => {
    const [w, h, d, wall] = [params.width!, params.height!, params.depth!, wallOf(params)];
    const inner = h - wall * 2;
    return [
      box(w, wall, d, [0, (h - wall) / 2, 0]),
      box(w, wall, d, [0, (wall - h) / 2, 0]),
      box(wall, inner, d, [(w - wall) / 2, 0, 0]),
      box(wall, inner, d, [(wall - w) / 2, 0, 0]),
      box(w - wall * 2, inner, wall, [0, 0, (wall - d) / 2]),
    ];
  },
  mount: 'weld',
  control: {
    label: 'Puerta',
    unit: '',
    default: 0,
    min: 0,
    max: 1,
    step: 1,
    verbs: ['Abrir la puerta', 'Cerrar la puerta'],
  },
  handle: ({ width: w, height: h, depth: d }) => {
    const thin = Math.min(w!, h!) * 0.07;
    return {
      shapes: [
        box(w!, h!, thin, [w! / 2, 0, 0]),
        box(thin * 0.8, h! * 0.35, thin, [w! * 0.9, 0, thin]),
      ],
      pivot: [w! / -2, 0, d! / 2 + thin * 0.55],
      axis: [0, 1, 0],
      from: 0,
      to: -1.9,
    };
  },
  chemical: (params) => {
    const [w, h, d, wall] = [params.width!, params.height!, params.depth!, wallOf(params)];
    return {
      kind: 'furnace',
      target: params.target!,
      chamber: {
        min: [wall - w / 2, wall - h / 2, wall - d / 2],
        max: [w / 2 - wall, h / 2 - wall, d / 2],
      },
    };
  },
  electrical: ({ width: w, height: h, depth: d, power, voltage }) => ({
    ports: [
      backwards(
        polarity([w! * 0.12, h! * -0.3, d! / -2], [w! * -0.12, h! * -0.3, d! / -2], w! * 0.025),
      ),
    ],
    model: { kind: 'resistor', resistance: voltage! ** 2 / power!, power: power! },
  }),
};

export const torch: PartDefinition = {
  type: 'chemistry.torch',
  name: 'Soplete',
  keywords: 'llama fuego quemador gas propano acetileno soldar calentar rojo vivo',
  category: 'chemistry',
  params: [
    width(0.3),
    length('size', 'Grosor', 0.07, [1, 2]),
    choice(
      'gas',
      'Gas',
      GASES.map(({ name }) => name),
    ),
    { ...quantity('power', 'Potencia de la llama', 'W', 3000, [50, 50_000]), ceiling: 500_000 },
    quantity('axis', 'Altura de la llama', 'm', 0.2, [0.02, 5]),
  ],
  defaultMaterial: 'plastic',
  shapes: ({ width: w, size, axis }) => {
    const radius = Math.min(size! / 2, axis!);
    const post = axis! - radius * 0.8;
    return [
      cylinder(radius, w! * 0.65, [w! * -0.175, 0, 0], ALONG_X),
      cylinder(radius * 0.4, w! * 0.35, [w! * 0.325, 0, 0], ALONG_X),
      box(w! * 0.3, post, radius, [w! * -0.175, (radius * -0.8 - axis!) / 2, 0]),
      box(w! * 0.65, axis! * 0.04, radius * 2, [w! * -0.175, axis! * -0.98, 0]),
    ];
  },
  control: { label: 'Encendido', unit: '', default: 1, min: 0, max: 1, step: 1 },
  chemical: ({ width: w, power, gas }) => {
    const { celsius, needsAir, focus } = GASES[gas!]!;
    // Una llama con el doble de gas no es el doble de larga.
    const reach = 0.22 * (power! / 3000) ** 0.4;
    return {
      kind: 'torch',
      nozzle: [w! / 2, 0, 0],
      ...{ power: power!, celsius, needsAir, reach, radius: reach * 0.09 },
      focus: reach * 0.09 * focus,
    };
  },
};

const crucibleWall = ({ radius, height: h }: PartParams) => Math.min(radius!, h!) * 0.18;

export const crucible: PartDefinition = {
  type: 'chemistry.crucible',
  name: 'Crisol',
  keywords: 'fundir metal colada lingote horno vaso ceramica',
  category: 'chemistry',
  params: [length('radius', 'Radio', 0.055, [0, 2], true), height(0.1)],
  defaultMaterial: 'ceramic',
  shapes: (params) => openVessel(params.radius!, params.height!, crucibleWall(params)),
  chemical: (params) => ({
    kind: 'crucible',
    interior: openCylinder(params.radius!, params.height!, crucibleWall(params)),
  }),
};

export const iceCube: PartDefinition = {
  type: 'chemistry.ice',
  name: 'Cubito de hielo',
  keywords: 'agua congelada frio enfriar derretir fundir',
  category: 'chemistry',
  params: [width(0.07), height(0.07), depth(0.07)],
  defaultMaterial: 'ice',
  shapes: ({ width: w, height: h, depth: d }) => [box(w!, h!, d!, [0, 0, 0])],
};

/** El CO₂ sale frío, pero pesa poco; el agua se lleva el calor al evaporarse. */
const AGENTS = [
  { name: 'CO₂', model: { agent: 'co2', reach: 2.5, cooling: 15 } },
  { name: 'Agua', model: { agent: 'water', reach: 4, cooling: 250 } },
] as const;

export const extinguisher: PartDefinition = {
  type: 'chemistry.extinguisher',
  name: 'Extintor',
  keywords: 'apagar fuego incendio llama co2 agua seguridad enfriar',
  category: 'chemistry',
  params: [
    height(0.45),
    length('radius', 'Radio', 0.075, [0, 2], true),
    choice(
      'agent',
      'Lleva',
      AGENTS.map(({ name }) => name),
    ),
  ],
  defaultMaterial: 'plastic',
  shapes: ({ height: h, radius: r }) => [
    cylinder(r!, h! * 0.8, [0, h! * -0.1, 0]),
    cylinder(r! * 0.35, h! * 0.12, [0, h! * 0.36, 0]),
    box(r! * 1.7, h! * 0.08, r! * 0.5, [r! * 0.5, h! * 0.46, 0]),
  ],
  chemical: ({ agent }) => ({ kind: 'extinguisher', ...AGENTS[agent!]!.model }),
};
