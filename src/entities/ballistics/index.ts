import { box, cylinder, height, placed } from '../building';
import { choice, length, quantity } from '../params';
import type { PartDefinition } from '../types';
import { AMMO, LININGS, PLATES, PROJECTILES, TIPS } from './data';
import { figureMass, figureShapes, POSTURES, REAL } from '@/systems/ballistics/figure';
import { loadOf } from './load';

const names = (list: readonly { readonly name: string }[]) => list.map(({ name }) => name);
const LYING = [0, 0, Math.SQRT1_2, Math.SQRT1_2] as const;

/** Lo que se le cambia a una munición; 0, lo que trae. */
const tune = (key: string, label: string, unit: string, max: number, ceiling: number) =>
  ({ ...quantity(key, label, unit, 0, [0, max]), ceiling, tunes: true }) as const;
const tuneTo = (key: string, label: string, options: readonly string[]) =>
  ({ ...choice(key, label, ['Como viene', ...options]), tunes: true }) as const;

export const ballistics: readonly PartDefinition[] = [
  {
    type: 'ballistics.gun',
    swaps: 'ammo',
    name: 'Cañón de laboratorio',
    keywords: 'balistica disparar bala municion cañon tiro proyectil',
    category: 'ballistics',
    params: [
      height(0.3),
      choice('ammo', 'Munición', names(AMMO)),
      { ...quantity('charge', 'Velocidad', '%', 100, [10, 120]), ceiling: 400 },
      tune('grams', 'Peso de la bala', 'g', 100, 1000),
      tune('calibre', 'Calibre', 'mm', 30, 60),
      tune('powder', 'Pólvora', 'g', 30, 500),
      tune('barrel', 'Largo del cañón', 'mm', 1500, 5000),
      tuneTo('projectile', 'Bala de', names(PROJECTILES)),
      tuneTo('tip', 'Punta', names(TIPS)),
    ],
    defaultMaterial: 'steel',
    shapes: ({ height: h }) => [
      box(h! * 1.5, h! * 0.2, h! * 0.9, [0, h! * -0.4, 0]),
      ...[-1, 1].map((side) =>
        box(h! * 0.12, h! * 0.42, h! * 0.42, [side * h! * 0.42, h! * -0.09, 0]),
      ),
      placed(
        { kind: 'cylinder', radius: h! * 0.1, height: h! * 1.7 },
        [h! * 0.2, h! * 0.167, 0],
        LYING,
      ),
      placed(
        { kind: 'cylinder', radius: h! * 0.17, height: h! * 0.4 },
        [h! * -0.55, h! * 0.167, 0],
        LYING,
      ),
      ...[-1, 1].map((side) =>
        box(h! * 1.3, h! * 0.34, h! * 0.03, [0, h! * -0.29, side * h! * 0.47]),
      ),
    ],
    control: {
      label: 'Disparar',
      unit: '',
      default: 0,
      min: 0,
      max: 1,
      step: 1,
      momentary: true,
    },
    apparatus: (params) => {
      const { height: h, charge } = params;
      const { ammo, length, projectile, powder } = loadOf(params);
      return {
        kind: 'gun',
        round: ammo,
        color: projectile.color,
        slender: length / ammo.diameter,
        powder,
        charge: charge! / 100,
        muzzle: [h! * 1.07, h! * 0.167, 0],
        reach: 6,
        height: h!,
      };
    },
    panel: ({ height: h }) => ({
      position: [0, h! * -0.29, h! * 0.4866],
      width: h! * 1.2,
      height: h! * 0.3,
      both: true,
    }),
  },
  {
    type: 'ballistics.target',
    swaps: 'plate',
    name: 'Placa de ensayo',
    keywords: 'balistica blindaje placa blanco chaleco kevlar gel cristal acero parar bala',
    category: 'ballistics',
    params: [
      height(0.36),
      choice('plate', 'Material', names(PLATES)),
      quantity('millimetres', 'Grosor', 'mm', 10, [0.5, 1500]),
    ],
    defaultMaterial: 'steel',
    shapes: ({ height: h, millimetres }) => {
      const thick = millimetres! / 1000;
      return [
        box(thick, h! * 0.72, h! * 0.72, [0, h! * 0.14, 0]),
        box(Math.max(h! * 0.2, thick + h! * 0.04), h! * 0.28, h! * 0.8, [0, h! * -0.36, 0]),
      ];
    },
    apparatus: ({ height: h, plate, millimetres }) => ({
      kind: 'target',
      plate: plate!,
      millimetres: millimetres!,
      height: h! * 0.72,
      lift: h! * 0.14,
      whole: h!,
    }),
    panel: ({ height: h }) => ({
      position: [0, h! * -0.36, h! * 0.402],
      width: h! * 0.36,
      height: h! * 0.24,
      both: true,
    }),
  },
  {
    type: 'ballistics.chronograph',
    name: 'Cronógrafo de balas',
    keywords: 'balistica velocidad medir bala barrera cronometro',
    category: 'ballistics',
    params: [height(0.36)],
    defaultMaterial: 'plastic',
    shapes: ({ height: h }) => [
      box(h! * 0.9, h! * 0.22, h! * 0.7, [0, h! * -0.39, 0]),
      ...[-1, 1].flatMap((end) => [
        ...[-1, 1].map((side) =>
          box(h! * 0.05, h! * 0.72, h! * 0.05, [end * h! * 0.4, h! * 0.08, side * h! * 0.32]),
        ),
        box(h! * 0.05, h! * 0.06, h! * 0.69, [end * h! * 0.4, h! * 0.47, 0]),
      ]),
    ],
    apparatus: ({ height: h }) => ({
      kind: 'chronograph',
      width: h! * 0.8,
      height: h! * 0.6,
      lift: h! * 0.08,
    }),
    panel: ({ height: h }) => ({
      position: [0, h! * -0.39, h! * 0.352],
      width: h! * 0.8,
      height: h! * 0.18,
      both: true,
    }),
  },
  {
    type: 'ballistics.pendulum',
    name: 'Péndulo balístico',
    keywords: 'balistica pendulo impulso cantidad de movimiento bala velocidad robins',
    category: 'ballistics',
    params: [height(0.9), quantity('kilograms', 'El bloque pesa', 'kg', 2, [0.2, 100])],
    defaultMaterial: 'steel',
    shapes: ({ height: h }) => [
      box(h! * 0.5, h! * 0.05, h! * 0.5, [0, h! * -0.475, 0]),
      ...[-1, 1].map((side) =>
        box(h! * 0.03, h! * 0.92, h! * 0.03, [0, h! * 0.01, side * h! * 0.2]),
      ),
      box(h! * 0.04, h! * 0.03, h! * 0.44, [0, h! * 0.485, 0]),
      ...[-1, 1].map((side) =>
        box(h! * 0.34, h! * 0.1, h! * 0.02, [0, h! * -0.4, side * h! * 0.24]),
      ),
    ],
    apparatus: ({ height: h, kilograms }) => ({
      kind: 'pendulum',
      size: h! * 0.2,
      kilograms: kilograms!,
      length: h! * 0.728,
      lift: h! * -0.243,
      top: h! * 0.485,
    }),
    panel: ({ height: h }) => ({
      position: [0, h! * -0.4, h! * 0.2511],
      width: h! * 0.32,
      height: h! * 0.09,
      both: true,
    }),
  },
  {
    type: 'ballistics.fireTest',
    swaps: 'lining',
    name: 'Horno de ensayo al fuego',
    keywords: 'fuego ignifugo cortafuegos resistencia incendio puerta aislar yeso',
    category: 'ballistics',
    params: [
      height(0.6),
      choice('lining', 'Placa', names(LININGS)),
      quantity('millimetres', 'Grosor', 'mm', 12.5, [1, 300]),
    ],
    defaultMaterial: 'concrete',
    shapes: ({ height: h }) => [
      box(h! * 0.86, h! * 0.12, h! * 0.6, [0, h! * -0.44, h! * -0.05]),
      box(h! * 0.86, h! * 0.1, h! * 0.6, [0, h! * 0.45, h! * -0.05]),
      ...[-1, 1].map((side) =>
        box(h! * 0.1, h! * 0.78, h! * 0.6, [side * h! * 0.38, h! * 0.01, h! * -0.05]),
      ),
      box(h! * 0.66, h! * 0.78, h! * 0.08, [0, h! * 0.01, h! * -0.31]),
      box(h! * 0.8, h! * 0.15, h! * 0.04, [0, h! * -0.425, h! * 0.27]),
    ],
    runs: true,
    control: { label: 'Acelerar', unit: '×', default: 0, min: 0, max: 600, step: 30 },
    apparatus: ({ height: h, lining, millimetres }) => ({
      kind: 'fireTest',
      lining: lining!,
      millimetres: millimetres!,
      height: h!,
    }),
    panel: ({ height: h }) => ({
      position: [0, h! * -0.425, h! * 0.2911],
      width: h! * 0.76,
      height: h! * 0.13,
    }),
  },
  {
    type: 'ballistics.charge',
    name: 'Carga de ensayo',
    keywords: 'explosion onda choque presion detonar energia tnt',
    category: 'ballistics',
    params: [
      length('radius', 'Radio', 0.05, [0, 2], true),
      { ...quantity('grams', 'Como TNT', 'g', 5, [0.1, 50]), ceiling: 500 },
    ],
    defaultMaterial: 'steel',
    shapes: ({ radius: r }) => [
      cylinder(r! * 1.7, r! * 0.4, [0, r! * -0.8, 0]),
      cylinder(r! * 0.12, r! * 0.8, [0, r! * -0.25, 0]),
      placed({ kind: 'sphere', radius: r! * 0.5 }, [0, r! * 0.5, 0], [0, 0, 0, 1]),
    ],
    control: {
      label: 'Detonar',
      unit: '',
      default: 0,
      min: 0,
      max: 1,
      step: 1,
      momentary: true,
    },
    apparatus: ({ radius: r, grams }) => ({ kind: 'charge', grams: grams!, radius: r! }),
  },
  {
    type: 'ballistics.dummy',
    swaps: 'posture',
    name: 'Maniquí de gel balístico',
    keywords:
      'maniqui muñeco dummy persona cuerpo gel balistico choque impacto accidente coche avion cohete',
    category: 'ballistics',
    params: [
      { ...height(REAL), label: 'Estatura', min: 0.3, max: 2.5, ceiling: 5 },
      choice('posture', 'Postura', POSTURES),
      choice('belt', 'Cinturón', ['De cadera', 'De tres puntos', 'Sin cinturón']),
      choice('airbag', 'Airbag', ['No', 'Sí']),
      choice('helmet', 'Casco', ['No', 'Sí']),
    ],
    defaultMaterial: 'ballistic-gel',
    shapes: ({ height: h, posture }) => figureShapes(posture!, h!),
    ownLook: true,
    mass: ({ height: h, posture }, density) => figureMass(posture!, h!, density),
    // Sentado va atado a lo que lo lleva; de pie, solo está apoyado.
    mount: ({ posture }) => (posture === 1 ? 'weld' : undefined),
    apparatus: ({ height: h, posture }) => ({ kind: 'dummy', height: h!, posture: posture! }),
  },
  {
    type: 'ballistics.pressureGauge',
    name: 'Sensor de onda de choque',
    keywords: 'explosion presion onda sensor pico medir',
    category: 'ballistics',
    params: [height(0.26)],
    defaultMaterial: 'plastic',
    shapes: ({ height: h }) => [
      box(h! * 0.8, h! * 0.4, h! * 0.4, [0, h! * -0.3, 0]),
      cylinder(h! * 0.05, h! * 0.4, [0, h! * 0.1, 0]),
      cylinder(h! * 0.13, h! * 0.2, [0, h! * 0.4, 0]),
    ],
    apparatus: ({ height: h }) => ({ kind: 'pressureGauge', height: h! }),
    panel: ({ height: h }) => ({
      position: [0, h! * -0.3, h! * 0.202],
      width: h! * 0.72,
      height: h! * 0.34,
    }),
  },
];
