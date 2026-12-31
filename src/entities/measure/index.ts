import type { Vec3 } from '@/core/math';
import { anemometer } from './anemometer';
import { PROBE_OHMS, PROBE_VOLTS } from '../apparatus';
import { ALONG_X, ALONG_Z, box, cylinder, forwards, height, neutral, width } from '../building';
import { choice, length, quantity } from '../params';
import type { ElectricalModel, PartDefinition } from '../types';

const MODES = ['voltage', 'current', 'resistance'] as const;
const SHOWS = ['time', 'speed', 'period', 'since'] as const;

/** Lo que es un multímetro para el circuito: casi un corte, casi un cable o una pila muy floja. */
const METERS: Readonly<Record<(typeof MODES)[number], ElectricalModel>> = {
  voltage: { kind: 'resistor', resistance: 10e6, power: 1 },
  // Más de 10 A lo queman.
  current: { kind: 'resistor', resistance: 0.01, power: 0.5 },
  resistance: {
    kind: 'battery',
    voltage: PROBE_VOLTS,
    resistance: PROBE_OHMS,
    capacity: 1000,
    charge: 1,
  },
};

export const measure: readonly PartDefinition[] = [
  {
    type: 'measure.scale',
    name: 'Balanza',
    keywords: 'peso masa pesar kilos gramos bascula medir',
    category: 'measure',
    params: [
      width(0.34),
      height(0.09),
      quantity('limit', 'Alcance', 'kg', 60, [0.1, 5000]),
      quantity('step', 'Precisión', 'g', 1, [0.01, 1000]),
    ],
    defaultMaterial: 'plastic-white',
    shapes: ({ width: w, height: h }) => [
      box(w!, h! * 0.72, w! * 0.98, [0, h! * -0.14, w! * 0.02]),
      cylinder(w! * 0.06, h! * 0.16, [0, h! * 0.3, 0]),
      box(w! * 0.96, h! * 0.12, w! * 0.86, [0, h! * 0.44, w! * -0.04]),
    ],
    control: { label: 'Tara', unit: '', default: 0, min: 0, max: 1, step: 1, momentary: true },
    apparatus: ({ width: w, height: h, limit, step }) => ({
      kind: 'scale',
      limit: limit!,
      step: step! / 1000,
      top: h! / 2,
      half: w! * 0.48,
    }),
    panel: ({ width: w, height: h }) => ({
      position: [0, h! * -0.14, w! * 0.511],
      width: w! * 0.62,
      height: h! * 0.6,
    }),
  },
  {
    type: 'measure.dynamometer',
    name: 'Dinamómetro',
    keywords: 'fuerza newton muelle tirar peso medir',
    category: 'measure',
    params: [
      height(0.3),
      length('radius', 'Radio', 0.03, [0, 2], true),
      quantity('limit', 'Alcance', 'N', 100, [0.1, 100_000]),
    ],
    defaultMaterial: 'plastic-white',
    mount: 'weld',
    mass: () => 0.15,
    shapes: ({ height: h, radius: r }) => [
      cylinder(r!, h! * 0.76, [0, h! * 0.04, 0]),
      cylinder(r! * 0.35, h! * 0.12, [0, h! * 0.44, 0]),
      cylinder(r! * 0.35, h! * 0.16, [0, h! * -0.42, 0]),
    ],
    apparatus: ({ limit }) => ({ kind: 'dynamometer', limit: limit! }),
    panel: ({ height: h, radius: r }) => ({
      position: [0, h! * 0.2, r! * 1.02],
      width: r! * 1.7,
      height: h! * 0.14,
    }),
  },
  {
    type: 'measure.photogate',
    name: 'Barrera de luz',
    keywords: 'cronometro fotopuerta tiempo velocidad periodo medir pendulo',
    category: 'measure',
    params: [
      width(0.36),
      height(0.4),
      quantity('flag', 'Ancho de lo que pasa', 'cm', 10, [0.1, 1000]),
      choice('shows', 'En grande', [
        'Tiempo de paso',
        'Velocidad',
        'Periodo',
        'Tiempo desde la otra barrera',
      ]),
    ],
    defaultMaterial: 'plastic',
    mount: 'weld',
    shapes: ({ width: w, height: h }) => {
      const thick = Math.min(w!, h!) * 0.1;
      return [
        box(w!, thick, thick * 2.4, [0, (thick - h!) / 2, 0]),
        ...[-1, 1].map((side) =>
          box(thick, h! - thick, thick, [(side * (w! - thick)) / 2, thick / 2, 0]),
        ),
        ...[-1, 1].map((side) =>
          box(w! * 0.5, thick * 2.6, thick * 0.5, [0, h! * -0.5 + thick * 1.7, side * thick * 1.1]),
        ),
      ];
    },
    emitter: ({ width: w, height: h }) => ({
      origins: [[(Math.min(w!, h!) * 0.1 - w! / 2) * 0.999 + 0.001, h! * 0.38, 0]],
      radius: 0.0015,
      wavelengths: [650],
    }),
    control: { label: 'Rayo', unit: '', default: 1, min: 0, max: 1, step: 1 },
    apparatus: ({ width: w, height: h, flag, shows }) => {
      const inside = w! / 2 - Math.min(w!, h!) * 0.1 - 0.002;
      return {
        kind: 'photogate',
        from: [-inside, h! * 0.38, 0],
        to: [inside, h! * 0.38, 0],
        flag: flag! / 100,
        shows: SHOWS[shows!]!,
      };
    },
    panel: ({ width: w, height: h }) => {
      const thick = Math.min(w!, h!) * 0.1;
      return {
        position: [0, h! * -0.5 + thick * 1.7, thick * 1.36],
        width: w! * 0.47,
        height: thick * 2.4,
        both: true,
      };
    },
  },
  {
    type: 'measure.multimeter',
    name: 'Multímetro',
    keywords: 'tester voltimetro amperimetro ohmetro polimetro tension corriente resistencia medir',
    category: 'measure',
    params: [
      width(0.16),
      height(0.24),
      choice('mode', 'Mide', ['Tensión (V)', 'Corriente (A)', 'Resistencia (Ω)']),
    ],
    defaultMaterial: 'plastic',
    shapes: ({ width: w, height: h }) => [
      box(w!, h!, w! * 0.4, [0, 0, 0]),
      cylinder(w! * 0.2, w! * 0.06, [0, h! * -0.08, w! * 0.22], ALONG_Z),
      box(w! * 0.05, w! * 0.32, w! * 0.03, [0, h! * -0.08, w! * 0.26]),
    ],
    electrical: ({ width: w, height: h, mode }) => ({
      ports: [
        forwards(
          neutral([w! * -0.25, h! * -0.38, w! * 0.2], [w! * 0.25, h! * -0.38, w! * 0.2], w! * 0.07),
        ),
      ],
      model: METERS[MODES[mode!]!],
    }),
    apparatus: ({ mode }) => ({ kind: 'multimeter', mode: MODES[mode!]! }),
    panel: ({ width: w, height: h }) => ({
      position: [0, h! * 0.28, w! * 0.2 + 0.001],
      width: w! * 0.86,
      height: h! * 0.32,
    }),
    failure: {
      notice: 'El multímetro se ha quemado: medía corriente sin nada que la frene.',
      repair: 'Cambiar el fusible',
    },
  },
  {
    type: 'measure.clamp',
    name: 'Vatímetro de pinza',
    keywords:
      'pinza amperimetrica potencia energia vatios amperios corriente consumo contador medir',
    category: 'measure',
    params: [width(0.3), height(0.32)],
    defaultMaterial: 'plastic',
    mount: 'weld',
    shapes: ({ width: w, height: h }) => [
      box(w! * 0.92, h! * 0.92, w! * 0.3, [0, h! * 0.04, 0]),
      box(w!, h! * 0.1, w! * 0.6, [0, h! * -0.45, 0]),
    ],
    control: {
      label: 'Contador a cero',
      unit: '',
      default: 0,
      min: 0,
      max: 1,
      step: 1,
      momentary: true,
    },
    apparatus: () => ({ kind: 'clamp' }),
    panel: ({ width: w, height: h }) => ({
      position: [0, h! * 0.08, w! * 0.15 + 0.001],
      width: w! * 0.84,
      height: h! * 0.72,
    }),
  },
  anemometer,
  {
    type: 'measure.manometer',
    name: 'Manómetro',
    keywords: 'presion profundidad agua pascal bar medir hidrostatica',
    category: 'measure',
    params: [height(0.5), length('reach', 'Alcance', 0.25, [0])],
    defaultMaterial: 'plastic-white',
    mount: 'weld',
    shapes: ({ height: h, reach }) => [
      box(h! * 0.3, h! * 0.04, h! * 0.3, [-reach!, h! * -0.48, 0]),
      cylinder(h! * 0.018, h! * 0.94, [-reach!, h! * 0.01, 0]),
      cylinder(h! * 0.014, reach!, [reach! * -0.5, h! * 0.47, 0], ALONG_X),
      cylinder(h! * 0.012, h! * 0.86, [0, h! * 0.05, 0]),
      cylinder(h! * 0.03, h! * 0.03, [0, h! * -0.38, 0]),
      box(h! * 0.34, h! * 0.24, h! * 0.12, [-reach!, h! * 0.2, 0]),
    ],
    apparatus: ({ height: h }) => ({ kind: 'manometer', tip: [0, h! * -0.38, 0] }),
    panel: ({ height: h, reach }) => ({
      position: [-reach!, h! * 0.2, h! * 0.06 + 0.001],
      width: h! * 0.31,
      height: h! * 0.21,
      both: true,
    }),
  },
  {
    type: 'measure.rangefinder',
    name: 'Medidor de distancia',
    keywords: 'metro laser distancia velocidad regla telemetro medir',
    category: 'measure',
    params: [width(0.16), length('size', 'Grosor', 0.08, [1, 2])],
    defaultMaterial: 'plastic',
    mount: 'weld',
    shapes: ({ width: w, size: s }) => [
      box(w!, s!, s!, [0, 0, 0]),
      cylinder(s! * 0.2, w! * 0.08, [w! * 0.5, 0, 0], ALONG_X),
    ],
    control: { label: 'Encendido', unit: '', default: 1, min: 0, max: 1, step: 1 },
    emitter: ({ width: w }) => ({
      origins: [[w! * 0.545, 0, 0] as Vec3],
      radius: 0.001,
      wavelengths: [650],
    }),
    apparatus: ({ width: w }) => ({
      kind: 'rangefinder',
      from: [w! * 0.545, 0, 0],
      range: 100,
    }),
    panel: ({ width: w, size: s }) => ({
      position: [0, 0, s! / 2 + 0.001],
      width: w! * 0.86,
      height: s! * 0.8,
      both: true,
    }),
  },
];
