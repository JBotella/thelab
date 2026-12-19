import type { Vec3 } from '@/core/math';
import { box, cylinder, depth, height, neutral, placed, terminal, width } from '../building';
import { length, quantity } from '../params';
import { INPUTS, OUTPUTS } from '../program';
import type { PartDefinition, Port } from '../types';

const contact = (w: number, h: number, size: number) => [
  neutral([w * -0.36, h, 0], [w * 0.36, h, 0], size),
];

export const automation: readonly PartDefinition[] = [
  {
    type: 'automation.button',
    name: 'Pulsador',
    keywords: 'boton timbre interruptor momentaneo',
    category: 'automation',
    params: [width(0.26), height(0.1), depth(0.2)],
    defaultMaterial: 'plastic-white',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h! * 0.6, d!, [0, h! * -0.2, 0]),
      cylinder(d! * 0.32, h! * 0.25, [0, h! * 0.2, 0]),
    ],
    mount: 'weld',
    electrical: ({ width: w, height: h, depth: d }) => ({
      ports: contact(w!, h! * 0.15, d! * 0.1),
      model: { kind: 'switch' },
    }),
    control: {
      label: 'Pulsado',
      unit: '',
      default: 0,
      min: 0,
      max: 1,
      step: 1,
      momentary: true,
    },
    handle: ({ height: h, depth: d }) => ({
      shapes: [cylinder(d! * 0.25, h! * 0.5, [0, 0, 0])],
      pivot: [0, h! * 0.4, 0],
      axis: [0, 1, 0],
      from: 0,
      to: 0,
      sink: h! * 0.18,
    }),
    note: 'Solo conduce mientras se mantiene pulsado. A pie, con E.',
  },
  {
    type: 'automation.presence',
    name: 'Sensor de presencia',
    keywords: 'detector movimiento distancia barrera laser infrarrojos final carrera',
    category: 'automation',
    params: [
      width(0.2),
      height(0.12),
      depth(0.16),
      { ...quantity('range', 'Alcance', 'm', 3, [0.02, 50]), reach: true },
    ],
    defaultMaterial: 'plastic-white',
    // Mira hacia +Y: puesto en una pared o en un poste, apunta hacia fuera.
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h! * 0.75, d!, [0, h! * -0.125, 0]),
      cylinder(d! * 0.26, h! * 0.25, [0, h! * 0.375, 0]),
    ],
    mount: 'weld',
    electrical: ({ width: w, height: h, depth: d }) => ({
      ports: contact(w!, h! * 0.28, d! * 0.11),
      model: { kind: 'sensor' },
    }),
    sensor: ({ height: h, range }) => ({ kind: 'beam', origin: [0, h! / 2, 0], range: range! }),
    note: 'Conduce cuando algo, o alguien, corta su rayo. Con un alcance de pocos centímetros sirve de final de carrera.',
  },
  {
    type: 'automation.light',
    name: 'Sensor de luz',
    keywords: 'fotocelula ldr crepuscular luminosidad',
    category: 'automation',
    params: [
      width(0.2),
      height(0.12),
      depth(0.16),
      quantity('threshold', 'Luz mínima', 'W/m²', 0.3, [0.001, 10_000]),
    ],
    defaultMaterial: 'plastic-white',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h! * 0.6, d!, [0, h! * -0.2, 0]),
      placed({ kind: 'sphere', radius: h! * 0.35 }, [0, h! * 0.15, 0]),
    ],
    mount: 'weld',
    electrical: ({ width: w, height: h, depth: d }) => ({
      ports: contact(w!, h! * 0.14, d! * 0.11),
      model: { kind: 'sensor' },
    }),
    sensor: ({ height: h, threshold }) => ({
      kind: 'light',
      origin: [0, h! / 2, 0],
      threshold: threshold!,
    }),
    note: 'Conduce cuando le llega luz de una bombilla o un LED. No nota la luz del techo ni la del sol. Lo que se ponga en medio le hace sombra.',
  },
  {
    type: 'automation.controller',
    name: 'Microcontrolador',
    keywords: 'arduino automata plc programa placa chip',
    category: 'automation',
    params: [width(0.6), height(0.06), depth(0.36)],
    defaultMaterial: 'circuit-board',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h! * 0.4, d!, [0, h! * -0.3, 0]),
      box(w! * 0.26, h! * 0.5, w! * 0.26, [0, h! * 0.15, 0]),
      box(w! * 0.1, h! * 0.9, d! * 0.16, [w! * -0.42, h! * 0.05, 0]),
      cylinder(w! * 0.03, h! * 0.5, [w! * 0.3, h! * 0.15, 0]),
    ],
    mount: 'weld',
    electrical: ({ width: w, height: h, depth: d }) => {
      const size = w! * 0.018;
      const at = (slot: number, row: number): Vec3 => [
        w! * (-0.4 + slot * 0.2),
        h! * -0.05,
        d! * 0.42 * row,
      ];
      const plus = terminal('+', '+', at(0, -1), size);
      const minus = terminal('-', '−', at(0, 1), size);
      return {
        ports: [
          [plus, minus],
          ...INPUTS.map((id, i): Port => [terminal(id, id, at(i + 1, -1), size), minus]),
          ...OUTPUTS.map((id, i): Port => [plus, terminal(id, id, at(i + 1, 1), size)]),
        ],
        model: { kind: 'controller' },
      };
    },
    note: 'Se alimenta con 5 a 30 V. Una entrada se enciende al conectarla al + a través de un pulsador o un sensor; una salida encendida da el + a lo que tenga conectado, que vuelve por el −.',
  },
  {
    type: 'automation.receiver',
    name: 'Mando de la persiana',
    keywords: 'puerta automatica motor abrir cerrar receptor',
    category: 'automation',
    params: [
      width(0.24),
      height(0.16),
      depth(0.14),
      quantity('voltage', 'Tensión nominal', 'V', 12, [0.1, 1000]),
      length('mast', 'Antena', 0.16, []),
    ],
    defaultMaterial: 'plastic',
    shapes: ({ width: w, height: h, depth: d, mast }) => [
      box(w!, h!, d!, [0, 0, 0]),
      cylinder(d! * 0.05, mast!, [w! * 0.36, h! / 2 + mast! / 2, 0]),
    ],
    mount: 'weld',
    electrical: ({ width: w, height: h, depth: d, voltage }) => ({
      ports: [
        neutral([w! * -0.3, h! * -0.2, d! * 0.5], [w! * 0.3, h! * -0.2, d! * 0.5], d! * 0.11),
      ],
      model: { kind: 'resistor', resistance: voltage! ** 2 / 2, power: 2 },
    }),
    opensDoor: ({ voltage }) => voltage! * 0.6,
    note: 'Con corriente, abre la persiana del laboratorio; al quitársela, la cierra.',
  },
];
