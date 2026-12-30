import {
  ALONG_X,
  box,
  cylinder,
  depth,
  dial,
  forwards,
  height,
  neutral,
  placed,
  polarity,
  sideways,
  width,
} from '../building';
import { length, quantity } from '../params';
import type { Vec3 } from '@/core/math';
import { NORMAL_CONDITIONS } from '../simulation';
import type { PartDefinition } from '../types';
import { plants } from './plants';
import { switchboard } from './switchboard';
import { turbine } from './turbine';

/** W/m² del sol a mediodía. */
const SUN_AT_NOON = NORMAL_CONDITIONS.sun;
/** Voltios de los enchufes. */
const MAINS = 230;
const regulator = (value: number, max: number) =>
  ({ label: 'Regulador', unit: 'V', default: value, min: 0, max, step: 1 }) as const;

export const electricity: readonly PartDefinition[] = [
  {
    type: 'electric.battery',
    name: 'Batería',
    keywords: 'pila acumulador energia',
    category: 'electricity',
    params: [
      width(0.5),
      height(0.35),
      depth(0.3),
      quantity('voltage', 'Tensión', 'V', 12, [0.1, 1000]),
      quantity('capacity', 'Capacidad', 'Ah', 50, [0.001, 10_000]),
      quantity('resistance', 'Resistencia interna', 'Ω', 0.01, [0.0001, 100]),
      quantity('charge', 'Carga al empezar', '%', 100, [0, 100]),
    ],
    defaultMaterial: 'plastic',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h! * 0.86, d!, [0, h! * -0.07, 0]),
      box(w! * 0.94, h! * 0.08, d! * 0.9, [0, h! * 0.4, 0]),
      ...[-1, 1].map((side) => cylinder(d! * 0.09, h! * 0.06, [side * w! * 0.32, h! * 0.47, 0])),
    ],
    electrical: ({ width: w, height: h, depth: d, voltage, capacity, resistance, charge }) => ({
      ports: [polarity([w! * 0.32, h! * 0.5, 0], [w! * -0.32, h! * 0.5, 0], d! * 0.11)],
      model: {
        kind: 'battery',
        voltage: voltage!,
        capacity: capacity!,
        resistance: resistance!,
        charge: charge! / 100,
      },
    }),
  },
  {
    type: 'electric.pack',
    name: 'Batería de coche',
    keywords: 'traccion vehiculo kart litio acumulador',
    category: 'electricity',
    params: [
      width(0.34),
      height(0.24),
      depth(0.3),
      quantity('voltage', 'Tensión', 'V', 96, [0.1, 1000]),
      quantity('capacity', 'Capacidad', 'Ah', 20, [0.001, 10_000]),
      quantity('resistance', 'Resistencia interna', 'Ω', 0.03, [0.0001, 100]),
      quantity('charge', 'Carga al empezar', '%', 100, [0, 100]),
    ],
    defaultMaterial: 'plastic',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h! * 0.86, d!, [0, h! * -0.07, 0]),
      box(w! * 0.94, h! * 0.08, d! * 0.9, [0, h! * 0.4, 0]),
      ...[-1, 1].map((side) => cylinder(d! * 0.09, h! * 0.06, [side * w! * 0.32, h! * 0.47, 0])),
    ],
    electrical: ({ width: w, height: h, depth: d, voltage, capacity, resistance, charge }) => ({
      ports: [polarity([w! * 0.32, h! * 0.5, 0], [w! * -0.32, h! * 0.5, 0], d! * 0.11)],
      model: {
        kind: 'battery',
        voltage: voltage!,
        capacity: capacity!,
        resistance: resistance!,
        charge: charge! / 100,
      },
    }),
  },
  {
    type: 'electric.solar',
    name: 'Placa solar',
    keywords: 'panel fotovoltaico sol luz energia renovable celula',
    category: 'electricity',
    params: [
      width(0.8),
      height(0.04),
      depth(0.5),
      quantity('voltage', 'Tensión en vacío', 'V', 21, [0.1, 1000]),
      quantity('yield', 'Rendimiento', '%', 20, [1, 50]),
    ],
    defaultMaterial: 'silicon',
    shapes: ({ width: w, height: h, depth: d }) => {
      const [columns, rows] = [
        Math.max(1, Math.round(w! / 0.13)),
        Math.max(1, Math.round(d! / 0.12)),
      ];
      const [dx, dz] = [(w! * 0.96) / columns, (d! * 0.94) / rows];
      return [
        box(w!, h! * 0.85, d!, [0, h! * -0.075, 0]),
        ...Array.from({ length: columns * rows }, (_, i) => {
          const [column, row] = [i % columns, Math.floor(i / columns)];
          const at = [(column - (columns - 1) / 2) * dx, h! * 0.425, (row - (rows - 1) / 2) * dz];
          return box(dx * 0.92, h! * 0.15, dz * 0.92, at as unknown as Vec3);
        }),
      ];
    },
    mount: 'weld',
    electrical: ({ width: w, height: h, depth: d, voltage, yield: percent }) => ({
      ports: [
        forwards(
          polarity([w! * 0.1, 0, d! * 0.5], [w! * -0.1, 0, d! * 0.5], Math.min(0.03, h! * 0.6)),
        ),
      ],
      model: {
        kind: 'solar',
        voltage: voltage!,
        power: (w! * d! * SUN_AT_NOON * percent!) / 100,
      },
    }),
  },
  turbine,
  ...plants,
  switchboard,
  {
    type: 'electric.outlet',
    name: 'Enchufe',
    keywords: 'toma corriente red pared clavija',
    category: 'electricity',
    params: [width(0.2), height(0.03), depth(0.2)],
    defaultMaterial: 'plastic-white',
    // Mira hacia +Y: al colocarlo en una pared queda de cara a la sala.
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h! * 0.7, d!, [0, h! * -0.15, 0]),
      placed(
        {
          kind: 'tube',
          radius: Math.min(w!, d!) * 0.4,
          innerRadius: Math.min(w!, d!) * 0.32,
          height: h! * 0.3,
        },
        [0, h! * 0.35, 0],
      ),
    ],
    mount: 'weld',
    electrical: ({ width: w, height: h }) => ({
      ports: [polarity([w! * 0.13, h! * 0.2, 0], [w! * -0.13, h! * 0.2, 0], w! * 0.06)],
      model: { kind: 'supply', voltage: MAINS, limit: 16, trips: true },
    }),
    failure: { notice: 'ha saltado', repair: 'Rearmar' },
  },
  {
    type: 'electric.transformer',
    name: 'Transformador',
    keywords: 'regulador voltaje tension adaptador variac',
    category: 'electricity',
    params: [
      width(0.5),
      height(0.32),
      depth(0.36),
      quantity('input', 'Tensión de entrada', 'V', MAINS, [0.1, 10_000]),
      quantity('power', 'Potencia', 'W', 1000, [0.1, 1_000_000]),
    ],
    defaultMaterial: 'steel',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h! * 0.9, d! * 0.94, [0, h! * -0.05, d! * -0.03]),
      box(w! * 0.5, h! * 0.6, d! * 0.06, [0, h! * -0.05, d! * 0.47]),
      ...[-1, 1].map((side) => box(w! * 0.34, h! * 0.1, d! * 0.3, [side * w! * 0.3, h! * 0.45, 0])),
    ],
    electrical: ({ width: w, height: h, input, power }) => {
      const pair = (side: number, prefix: string, name: string) =>
        polarity(
          [w! * (side * 0.3 + 0.08), h! * 0.5, 0],
          [w! * (side * 0.3 - 0.08), h! * 0.5, 0],
          w! * 0.045,
          prefix,
          name,
        );
      return {
        ports: [pair(-1, 'in', 'entrada '), pair(1, 'out', 'salida ')],
        model: { kind: 'transformer', input: input!, power: power! },
      };
    },
    control: regulator(12, 250),
    handle: ({ height: h, depth: d }) => dial(h! * 0.2, [0, h! * -0.05, d! * 0.53]),
  },
  {
    type: 'electric.supply',
    name: 'Fuente de alimentación',
    keywords: 'laboratorio regulable regulador voltaje tension corriente',
    category: 'electricity',
    params: [
      width(0.5),
      height(0.3),
      depth(0.4),
      quantity('limit', 'Corriente máxima', 'A', 20, [0.001, 10_000]),
    ],
    defaultMaterial: 'steel',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h! * 0.92, d! * 0.94, [0, h! * 0.04, d! * -0.03]),
      box(w! * 0.96, h! * 0.8, d! * 0.06, [0, h! * 0.04, d! * 0.47]),
      ...[-1, 1].map((side) =>
        box(w! * 0.08, h! * 0.08, d! * 0.8, [side * w! * 0.4, h! * -0.46, 0]),
      ),
    ],
    electrical: ({ width: w, height: h, depth: d, limit }) => ({
      ports: [
        forwards(
          polarity(
            [w! * 0.36, h! * -0.12, d! * 0.51],
            [w! * 0.18, h! * -0.12, d! * 0.51],
            h! * 0.09,
          ),
        ),
      ],
      model: { kind: 'supply', voltage: null, limit: limit! },
    }),
    control: regulator(12, 60),
    handle: ({ width: w, height: h, depth: d }) =>
      dial(h! * 0.2, [w! * -0.2, h! * 0.04, d! * 0.53]),
  },
  {
    type: 'electric.alternator',
    name: 'Generador de alterna',
    keywords: 'corriente alterna ca onda senoidal frecuencia hercios alternador',
    category: 'electricity',
    params: [
      width(0.5),
      height(0.32),
      depth(0.34),
      quantity('voltage', 'Tensión de pico', 'V', 12, [0.1, 1000]),
      quantity('limit', 'Corriente máxima', 'A', 20, [0.001, 10_000]),
    ],
    defaultMaterial: 'plastic',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h! * 0.12, d!, [0, h! * -0.44, 0]),
      cylinder(h! * 0.36, w! * 0.7, [0, h! * -0.02, 0], ALONG_X),
      cylinder(h! * 0.24, w! * 0.9, [0, h! * -0.02, 0], ALONG_X),
      box(w! * 0.46, h! * 0.2, d! * 0.5, [0, h! * 0.4, 0]),
    ],
    electrical: ({ width: w, height: h, voltage, limit }) => ({
      ports: [neutral([w! * -0.16, h! * 0.52, 0], [w! * 0.16, h! * 0.52, 0], w! * 0.05)],
      model: { kind: 'alternator', voltage: voltage!, limit: limit! },
    }),
    control: { label: 'Frecuencia', unit: 'Hz', default: 1, min: 0.25, max: 5, step: 0.25 },
    handle: ({ height: h, depth: d }) => dial(h! * 0.16, [0, h! * -0.02, d! * 0.42]),
    failure: { notice: 'se ha parado por sobrecarga', repair: 'Rearmar' },
  },
  {
    type: 'electric.switch',
    name: 'Interruptor',
    keywords: 'boton llave encender apagar',
    category: 'electricity',
    params: [width(0.3), height(0.12), depth(0.2)],
    defaultMaterial: 'plastic-white',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h! * 0.8, d!, [0, h! * -0.1, 0]),
      box(w! * 0.4, h! * 0.2, d! * 0.6, [0, h! * 0.4, 0]),
    ],
    mount: 'weld',
    electrical: ({ width: w, height: h, depth: d }) => ({
      ports: [neutral([w! * -0.38, h! * 0.34, 0], [w! * 0.38, h! * 0.34, 0], d! * 0.11)],
      model: { kind: 'switch' },
    }),
    control: { label: 'Encendido', unit: '', default: 0, min: 0, max: 1, step: 1 },
    handle: ({ width: w, height: h }) => ({
      shapes: [cylinder(w! * 0.045, w! * 0.36, [0, w! * 0.18, 0])],
      pivot: [0, h! * 0.4, 0],
      axis: [0, 0, 1],
      from: 0.55,
      to: -0.55,
    }),
  },
  {
    type: 'electric.fuse',
    name: 'Fusible',
    keywords: 'proteccion cortocircuito fundir plomo',
    category: 'electricity',
    params: [
      width(0.3),
      height(0.1),
      depth(0.12),
      quantity('rating', 'Corriente máxima', 'A', 10, [0.001, 10_000]),
    ],
    defaultMaterial: 'plastic-white',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h! * 0.4, d!, [0, h! * -0.3, 0]),
      ...[-1, 1].map((side) =>
        box(w! * 0.08, h! * 0.7, d! * 0.5, [side * w! * 0.24, h! * 0.15, 0]),
      ),
      cylinder(h! * 0.22, w! * 0.6, [0, h! * 0.24, 0], ALONG_X),
    ],
    mount: 'weld',
    electrical: ({ width: w, height: h, rating }) => ({
      ports: [sideways(neutral([w! * -0.42, h! * 0.02, 0], [w! * 0.42, h! * 0.02, 0], h! * 0.17))],
      model: { kind: 'fuse', rating: rating! },
    }),
    failure: { notice: 'se ha fundido', repair: 'Cambiar fusible' },
  },
  {
    type: 'electric.resistor',
    name: 'Resistencia',
    keywords: 'ohmio limitar calentador',
    category: 'electricity',
    params: [
      length('length', 'Largo', 0.4, [0]),
      length('radius', 'Radio', 0.07, [1, 2], true),
      quantity('resistance', 'Resistencia', 'Ω', 10, [0.001, 1_000_000]),
      quantity('power', 'Potencia máxima', 'W', 100, [0.01, 1_000_000]),
    ],
    defaultMaterial: 'concrete',
    shapes: ({ length: l, radius: r }) => [
      cylinder(r! * 0.85, l! * 0.9, [0, 0, 0], ALONG_X),
      ...[-1, 1].map((side) => cylinder(r!, l! * 0.16, [side * l! * 0.36, 0, 0], ALONG_X)),
    ],
    electrical: ({ length: l, radius: r, resistance, power }) => ({
      ports: [sideways(neutral([l! * -0.47, 0, 0], [l! * 0.47, 0, 0], r! * 0.4))],
      model: { kind: 'resistor', resistance: resistance!, power: power! },
    }),
  },
  {
    type: 'electric.bulb',
    name: 'Bombilla',
    keywords: 'lampara luz foco',
    category: 'electricity',
    params: [
      length('radius', 'Radio', 0.13, [0, 1, 2], true),
      quantity('voltage', 'Tensión nominal', 'V', 12, [0.1, 1000]),
      quantity('power', 'Potencia nominal', 'W', 20, [0.01, 100_000]),
    ],
    defaultMaterial: 'plastic-white',
    shapes: ({ radius: r }) => [
      cylinder(r! * 1.1, r! * 0.4, [0, r! * -1.3, 0]),
      cylinder(r! * 0.5, r! * 0.5, [0, r! * -0.9, 0]),
      placed({ kind: 'sphere', radius: r! }, [0, r! * 0.1, 0]),
    ],
    electrical: ({ radius: r, voltage, power }) => ({
      ports: [sideways(neutral([r! * -0.82, r! * -1.06, 0], [r! * 0.82, r! * -1.06, 0], r! * 0.2))],
      model: { kind: 'resistor', resistance: voltage! ** 2 / power!, power: power! },
    }),
    lamp: ({ radius: r, power }) => ({ position: [0, r! * 0.1, 0], radius: r!, power: power! }),
  },
];
