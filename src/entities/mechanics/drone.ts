import { quatFromEuler } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { box, cylinder, polarity } from '../building';
import { choice, length, quantity } from '../params';
import type { PartDefinition, PartParams } from '../types';

/** Alto de un rotor, y altura de sus palas desde su centro, en radios. */
const TALL = 0.36;
const BLADES = 0.12;

function rotorShapes({ radius: r, sense }: PartParams): PlacedShape[] {
  const bottom = -(r! * TALL) / 2;
  const hub = r! * 0.09;
  const twist = sense === 1 ? 0.3 : -0.3;
  const moving = (placed: PlacedShape): PlacedShape => ({ ...placed, wheel: true });
  return [
    cylinder(r! * 0.17, r! * 0.05, [0, bottom + r! * 0.025, 0]),
    cylinder(r! * 0.14, r! * 0.2, [0, bottom + r! * 0.15, 0]),
    moving(cylinder(hub, r! * TALL * 0.31, [0, (r! * TALL) / 2 - r! * TALL * 0.155, 0])),
    ...[-1, 1].map((side): PlacedShape => {
      const long = r! - hub * 0.8;
      return {
        shape: { kind: 'box', width: long, height: r! * 0.02, depth: r! * 0.15 },
        position: [side * (hub * 0.8 + long / 2), r! * BLADES, 0],
        // Torcidas al revés una que otra: así las dos echan el aire hacia abajo.
        rotation: quatFromEuler(side * twist, 0, 0),
        wheel: true,
      };
    }),
  ];
}

/** Lo que hace falta para construir un dron, además de un armazón. */
export const drones: readonly PartDefinition[] = [
  {
    type: 'motor.rotor',
    name: 'Rotor eléctrico',
    keywords: 'dron drone helice volar cuadricoptero multirrotor motor',
    category: 'motors',
    params: [
      length('radius', 'Radio de la hélice', 0.13, [0, 1, 2], true),
      quantity('power', 'Potencia', 'W', 300, [1, 100_000]),
      choice('sense', 'Gira', ['A derechas', 'A izquierdas']),
    ],
    defaultMaterial: 'plastic',
    shapes: rotorShapes,
    mass: ({ radius }) => 0.03 + 5 * radius! ** 2,
    mount: 'weld',
    control: { label: 'Potencia', unit: '%', default: 100, min: 0, max: 100, step: 5 },
    propeller: ({ radius: r, sense, power }) => ({
      radius: r!,
      at: [0, r! * BLADES, 0],
      sense: sense === 1 ? -1 : 1,
      axis: [0, 1, 0],
      electric: power!,
    }),
  },
  {
    type: 'automation.autopilot',
    name: 'Controladora de vuelo',
    keywords: 'dron drone estabilizar piloto giroscopio volar cuadricoptero multirrotor',
    category: 'automation',
    params: [
      length('width', 'Ancho', 0.09, [0, 2]),
      quantity('voltage', 'Tensión', 'V', 22.2, [1, 1000]),
    ],
    defaultMaterial: 'plastic-white',
    shapes: ({ width: w }) => [
      box(w!, w! * 0.26, w!, [0, w! * -0.05, 0]),
      // La flecha que dice hacia dónde mira.
      {
        shape: { kind: 'prism', side: w! * 0.36, height: w! * 0.1 },
        position: [0, w! * 0.13, w! * -0.16],
        rotation: quatFromEuler(0, Math.PI, 0),
      },
      ...[-1, 1].map((side) =>
        cylinder(w! * 0.06, w! * 0.1, [side * w! * 0.28, w! * 0.13, w! * 0.32]),
      ),
    ],
    mass: ({ width }) => 0.05 * (width! / 0.09) ** 3,
    mount: 'weld',
    airborne: true,
    autopilot: true,
    control: {
      label: 'Vuelo manual',
      unit: '',
      default: 0,
      min: 0,
      max: 1,
      step: 1,
      verbs: ['volar sin ayuda', 'volar con ayuda'],
    },
    electrical: ({ width: w, voltage }) => ({
      ports: [
        polarity([w! * 0.28, w! * 0.18, w! * 0.32], [w! * -0.28, w! * 0.18, w! * 0.32], w! * 0.09),
      ],
      model: { kind: 'regulator', voltage: voltage! },
    }),
  },
  {
    type: 'automation.remote',
    name: 'Mando a distancia',
    keywords: 'dron drone emisora radio control pilotar volar',
    category: 'automation',
    params: [length('width', 'Ancho', 0.2, [0, 1, 2])],
    defaultMaterial: 'plastic',
    shapes: ({ width: w }) => [
      box(w!, w! * 0.2, w! * 0.6, [0, w! * -0.1, 0]),
      ...[-1, 1].flatMap((side) => [
        cylinder(w! * 0.11, w! * 0.03, [side * w! * 0.27, w! * 0.015, w! * -0.05]),
        cylinder(w! * 0.03, w! * 0.17, [side * w! * 0.27, w! * 0.115, w! * -0.05]),
      ]),
    ],
    mass: ({ width }) => 0.4 * (width! / 0.2) ** 3,
    remote: true,
  },
  {
    type: 'electric.lipo',
    name: 'Batería de dron',
    keywords: 'lipo litio ligera acumulador pila drone volar',
    category: 'electricity',
    params: [
      length('width', 'Ancho', 0.06, [0]),
      length('height', 'Alto', 0.045, [1]),
      length('depth', 'Fondo', 0.14, [2]),
      quantity('voltage', 'Tensión', 'V', 22.2, [0.1, 1000]),
      quantity('capacity', 'Capacidad', 'Ah', 5, [0.001, 1000]),
      quantity('resistance', 'Resistencia interna', 'Ω', 0.02, [0.0001, 100]),
      quantity('charge', 'Carga al empezar', '%', 100, [0, 100]),
    ],
    defaultMaterial: 'plastic',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h! * 0.9, d!, [0, h! * -0.05, 0]),
      ...[-1, 1].map((side) =>
        cylinder(w! * 0.1, h! * 0.1, [side * w! * 0.25, h! * 0.45, d! * 0.4]),
      ),
    ],
    // Las de litio guardan unos 180 Wh por kilo.
    mass: ({ voltage, capacity }) => 0.02 + (voltage! * capacity!) / 180,
    mount: 'weld',
    airborne: true,
    electrical: ({ width: w, height: h, depth: d, voltage, capacity, resistance, charge }) => ({
      ports: [
        polarity([w! * 0.25, h! * 0.5, d! * 0.4], [w! * -0.25, h! * 0.5, d! * 0.4], w! * 0.13),
      ],
      model: {
        kind: 'battery',
        voltage: voltage!,
        capacity: capacity!,
        resistance: resistance!,
        charge: charge! / 100,
      },
    }),
  },
];
