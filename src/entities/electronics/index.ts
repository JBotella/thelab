import type { Vec3 } from '@/core/math';
import {
  ALONG_X,
  ALONG_Z,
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
  terminal,
  width,
} from '../building';
import { choice, length, quantity } from '../params';
import type { PartDefinition } from '../types';

export const LED_COLORS = [
  { name: 'Rojo', color: '#ff2a1f' },
  { name: 'Verde', color: '#2bff5a' },
  { name: 'Azul', color: '#2f7bff' },
  { name: 'Amarillo', color: '#ffc81f' },
  { name: 'Blanco', color: '#f3f6ff' },
] as const;

const rating = (value: number) =>
  quantity('rating', 'Corriente máxima', 'A', value, [0.001, 10_000]);

export const electronics: readonly PartDefinition[] = [
  {
    type: 'electronic.diode',
    name: 'Diodo',
    keywords: 'rectificador semiconductor',
    category: 'electronics',
    params: [
      length('length', 'Largo', 0.36, [0]),
      length('radius', 'Radio', 0.06, [1, 2], true),
      quantity('forward', 'Caída de tensión', 'V', 0.7, [0.1, 10]),
      rating(30),
    ],
    defaultMaterial: 'rubber',
    // La banda señala el lado por el que sale la corriente, como en los de verdad.
    shapes: ({ length: l, radius: r }) => [
      cylinder(r!, l! * 0.6, [0, 0, 0], ALONG_X),
      cylinder(r! * 1.06, l! * 0.07, [l! * 0.2, 0, 0], ALONG_X),
      cylinder(r! * 0.2, l! * 0.96, [0, 0, 0], ALONG_X),
    ],
    electrical: ({ length: l, radius: r, forward, rating: amperes }) => ({
      ports: [sideways(polarity([l! * -0.47, 0, 0], [l! * 0.47, 0, 0], r! * 0.42))],
      model: { kind: 'diode', forward: forward!, rating: amperes! },
    }),
  },
  {
    type: 'electronic.led',
    name: 'LED',
    keywords: 'luz diodo piloto indicador',
    category: 'electronics',
    params: [
      length('radius', 'Radio', 0.08, [0, 1, 2], true),
      choice(
        'color',
        'Color',
        LED_COLORS.map(({ name }) => name),
      ),
      quantity('forward', 'Caída de tensión', 'V', 3, [0.1, 100]),
      rating(1),
    ],
    defaultMaterial: 'plastic-white',
    shapes: ({ radius: r }) => [
      cylinder(r! * 1.5, r! * 0.5, [0, r! * -1.05, 0]),
      cylinder(r! * 0.98, r! * 0.9, [0, r! * -0.4, 0]),
      placed({ kind: 'sphere', radius: r! }, [0, 0, 0]),
    ],
    mount: 'weld',
    electrical: ({ radius: r, forward, rating: amperes }) => ({
      ports: [polarity([r! * -1.25, r! * -0.8, 0], [r! * 1.25, r! * -0.8, 0], r! * 0.2)],
      model: { kind: 'diode', forward: forward!, rating: amperes! },
    }),
    lamp: ({ radius: r, forward, rating: amperes, color }) => ({
      position: [0, 0, 0],
      radius: r!,
      power: forward! * amperes!,
      color: LED_COLORS[color!]?.color ?? LED_COLORS[0].color,
    }),
  },
  {
    type: 'electronic.capacitor',
    name: 'Condensador',
    keywords: 'capacidad filtro carga faradio',
    category: 'electronics',
    params: [
      length('radius', 'Radio', 0.09, [0, 2], true),
      height(0.28),
      quantity('capacitance', 'Capacidad', 'mF', 100, [0.001, 100_000]),
      quantity('voltage', 'Tensión máxima', 'V', 25, [1, 10_000]),
    ],
    defaultMaterial: 'plastic',
    shapes: ({ radius: r, height: h }) => [
      cylinder(r!, h! * 0.94, [0, h! * -0.03, 0]),
      ...[-1, 1].map((side) => cylinder(r! * 0.2, h! * 0.06, [side * r! * 0.5, h! * 0.47, 0])),
    ],
    electrical: ({ radius: r, height: h, capacitance, voltage }) => ({
      ports: [polarity([r! * 0.5, h! * 0.5, 0], [r! * -0.5, h! * 0.5, 0], r! * 0.24)],
      model: { kind: 'capacitor', capacitance: capacitance! / 1000, voltage: voltage! },
    }),
  },
  {
    type: 'electronic.inductor',
    name: 'Bobina',
    keywords: 'inductancia electroiman henrio filtro carrete',
    category: 'electronics',
    params: [
      length('length', 'Largo', 0.4, [0]),
      length('radius', 'Radio', 0.1, [1, 2], true),
      quantity('inductance', 'Inductancia', 'H', 1, [0.0001, 1000]),
      quantity('resistance', 'Resistencia del hilo', 'Ω', 0.2, [0.0001, 10_000]),
      rating(30),
    ],
    defaultMaterial: 'copper',
    shapes: ({ length: l, radius: r }) => [
      cylinder(r! * 0.5, l! * 0.96, [0, 0, 0], ALONG_X),
      ...Array.from({ length: 7 }, (_, i) =>
        cylinder(r!, l! * 0.07, [l! * 0.1 * (i - 3), 0, 0], ALONG_X),
      ),
    ],
    electrical: ({ length: l, radius: r, inductance, resistance, rating: amperes }) => ({
      ports: [sideways(neutral([l! * -0.47, 0, 0], [l! * 0.47, 0, 0], r! * 0.3))],
      model: {
        kind: 'inductor',
        inductance: inductance!,
        resistance: resistance!,
        rating: amperes!,
      },
    }),
  },
  {
    type: 'electronic.oscilloscope',
    name: 'Osciloscopio',
    keywords: 'pantalla onda grafica medir voltimetro tension señal',
    category: 'electronics',
    params: [width(0.7), height(0.44), depth(0.3)],
    defaultMaterial: 'plastic-white',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h! * 0.92, d! * 0.94, [0, h! * 0.04, d! * -0.03]),
      box(w! * 0.64, h! * 0.72, d! * 0.06, [w! * -0.15, h! * 0.08, d! * 0.47]),
      ...[-1, 1].map((side) =>
        box(w! * 0.08, h! * 0.08, d! * 0.8, [side * w! * 0.4, h! * -0.46, 0]),
      ),
    ],
    electrical: ({ width: w, height: h, depth: d }) => {
      const channel = (number: number, y: number) =>
        forwards(
          polarity(
            [w! * 0.28, h! * y, d! * 0.45],
            [w! * 0.4, h! * y, d! * 0.45],
            w! * 0.03,
            `${number}`,
            `canal ${number} `,
          ),
        );
      return { ports: [channel(1, -0.06), channel(2, -0.28)], model: { kind: 'oscilloscope' } };
    },
    screen: ({ width: w, height: h, depth: d }) => ({
      position: [w! * -0.15, h! * 0.08, d! * 0.503],
      width: w! * 0.6,
      height: h! * 0.66,
    }),
    control: { label: 'Tiempo en pantalla', unit: 's', default: 4, min: 1, max: 10, step: 1 },
    handle: ({ width: w, height: h, depth: d }) =>
      dial(h! * 0.12, [w! * 0.34, h! * 0.26, d! * 0.47]),
  },
  {
    type: 'electronic.transistor',
    name: 'Transistor',
    keywords: 'mosfet amplificador interruptor semiconductor puerta',
    category: 'electronics',
    params: [width(0.24), height(0.28), depth(0.09), rating(30)],
    defaultMaterial: 'rubber',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h! * 0.55, d! * 0.8, [0, h! * 0.02, d! * 0.1]),
      box(w!, h! * 0.75, d! * 0.2, [0, h! * 0.125, d! * -0.4]),
      box(w! * 1.1, h! * 0.06, d! * 2, [0, h! * -0.47, 0]),
      ...[-1, 0, 1].map((side) =>
        box(w! * 0.08, h! * 0.2, d! * 0.2, [side * w! * 0.34, h! * -0.34, d! * 0.1]),
      ),
    ],
    electrical: ({ width: w, height: h, depth: d, rating: amperes }) => {
      const at = (side: number): Vec3 => [side * w! * 0.34, h! * -0.42, d! * 0.6];
      const size = w! * 0.085;
      const source = terminal('s', 'surtidor', at(1), size);
      return {
        ports: [
          [terminal('d', 'drenador', at(0), size), source],
          [terminal('g', 'puerta', at(-1), size), source],
        ],
        model: { kind: 'transistor', rating: amperes! },
      };
    },
  },
  {
    type: 'electronic.relay',
    name: 'Relé',
    keywords: 'contactor bobina interruptor electroiman',
    category: 'electronics',
    params: [
      width(0.36),
      height(0.24),
      depth(0.26),
      quantity('voltage', 'Tensión de la bobina', 'V', 12, [0.1, 1000]),
      quantity('power', 'Consumo de la bobina', 'W', 2, [0.001, 1000]),
    ],
    defaultMaterial: 'plastic',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w! * 0.8, h! * 0.8, d! * 0.7, [0, h! * 0.1, 0]),
      box(w!, h! * 0.2, d!, [0, h! * -0.4, 0]),
    ],
    mount: 'weld',
    electrical: ({ width: w, height: h, depth: d, voltage, power }) => {
      const y = h! * -0.28;
      const size = d! * 0.06;
      const front = (id: string, name: string, side: number) =>
        terminal(id, name, [side * w! * 0.36, y, d! * 0.44], size);
      const common = front('com', 'común', -1);
      return {
        ports: [
          [
            terminal('ca', 'bobina', [w! * -0.36, y, d! * -0.44], size),
            terminal('cb', 'bobina', [w! * 0.36, y, d! * -0.44], size),
          ],
          [common, front('no', 'abierto en reposo', 0)],
          [common, front('nc', 'cerrado en reposo', 1)],
        ],
        model: { kind: 'relay', voltage: voltage!, power: power! },
      };
    },
  },
  {
    type: 'electronic.potentiometer',
    name: 'Potenciómetro',
    keywords: 'resistencia variable regulador volumen mando',
    category: 'electronics',
    params: [
      width(0.26),
      height(0.22),
      depth(0.12),
      quantity('resistance', 'Resistencia', 'Ω', 100, [0.01, 10_000_000]),
      quantity('power', 'Potencia máxima', 'W', 25, [0.01, 100_000]),
    ],
    defaultMaterial: 'plastic-white',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h!, d! * 0.7, [0, 0, d! * -0.15]),
      cylinder(h! * 0.12, d! * 0.2, [0, h! * 0.14, d! * 0.26], ALONG_Z),
    ],
    electrical: ({ width: w, height: h, depth: d, resistance, power }) => {
      const at = (id: string, name: string, side: number) => ({
        ...terminal(id, name, [side * w! * 0.34, h! * -0.34, d! * 0.22], w! * 0.07),
        direction: [0, 0, 1] as Vec3,
      });
      const wiper = at('w', 'cursor', 0);
      return {
        ports: [
          [at('a', 'máximo', 1), wiper],
          [wiper, at('b', 'mínimo', -1)],
        ],
        model: { kind: 'potentiometer', resistance: resistance!, power: power! },
      };
    },
    control: { label: 'Posición', unit: '%', default: 50, min: 0, max: 100, step: 2 },
    handle: ({ height: h, depth: d }) => dial(h! * 0.22, [0, h! * 0.14, d! * 0.36]),
  },
];
