import { ALONG_X, box, cylinder, forwards, height, polarity, sideways, width } from '../building';
import { choice, length, quantity } from '../params';
import type { PartDefinition } from '../types';

/** T de cada material de imán, con sus kg/m³. El orden se guarda en las partidas. */
const MAGNETS = [
  { name: 'Ferrita (0,4 T)', remanence: 0.4 },
  { name: 'Álnico (0,8 T)', remanence: 0.8 },
  { name: 'Neodimio (1,2 T)', remanence: 1.2 },
] as const;
const DENSITY = 7500;

/** Ω de una bobina de hilo de cobre: lo que miden sus vueltas entre lo gruesas que son. */
const COPPER = 1.7e-8;
export const windingResistance = (turns: number, turn: number, wire: number): number =>
  (COPPER * turns * turn) / (Math.PI * (wire / 2) ** 2);

export const magnetism: readonly PartDefinition[] = [
  {
    type: 'magnet.bar',
    name: 'Imán',
    keywords: 'iman barra neodimio ferrita polo norte sur atraer',
    category: 'magnetism',
    params: [
      length('length', 'Largo', 0.12, [0]),
      length('radius', 'Radio', 0.015, [1, 2], true),
      choice(
        'kind',
        'Material',
        MAGNETS.map(({ name }) => name),
      ),
    ],
    defaultMaterial: 'zinc',
    mount: 'weld',
    mass: ({ length: l, radius: r }) => DENSITY * Math.PI * r! ** 2 * l!,
    shapes: ({ length: l, radius: r }) => [cylinder(r!, l!, [0, 0, 0], ALONG_X)],
    magnet: ({ length: l, radius: r, kind }) => ({
      center: [0, 0, 0],
      axis: [1, 0, 0],
      length: l!,
      radius: r!,
      remanence: MAGNETS[kind!]!.remanence,
    }),
  },
  {
    type: 'magnet.coil',
    name: 'Electroimán',
    keywords: 'iman bobina solenoide nucleo hierro corriente electroiman grua',
    category: 'magnetism',
    params: [
      length('length', 'Largo', 0.12, [1]),
      length('radius', 'Radio del núcleo', 0.02, [0, 2], true),
      quantity('turns', 'Vueltas', '', 400, [1, 100_000]),
      quantity('wire', 'Grosor del hilo', 'mm', 0.8, [0.05, 10]),
      choice('core', 'Núcleo', ['Hierro', 'Aire']),
    ],
    defaultMaterial: 'copper',
    mount: 'weld',
    shapes: ({ length: l, radius: r, core }) => [
      cylinder(r! * 1.7, l! * 0.84, [0, 0, 0]),
      ...[-1, 1].map((side) => cylinder(r! * 2, l! * 0.06, [0, side * l! * 0.44, 0])),
      ...(core ? [] : [cylinder(r!, l!, [0, 0, 0])]),
      box(r! * 1.6, l! * 0.2, r! * 0.5, [0, l! * -0.28, r! * 1.8]),
    ],
    electrical: ({ length: l, radius: r, turns, wire }) => ({
      ports: [
        forwards(
          polarity(
            [r! * 0.4, l! * -0.28, r! * 2.05],
            [r! * -0.4, l! * -0.28, r! * 2.05],
            r! * 0.25,
          ),
        ),
      ],
      model: {
        kind: 'inductor',
        inductance: Math.min(1, 4e-7 * Math.PI * turns! ** 2 * Math.PI * r! ** 2 * (10 / l!)),
        resistance: windingResistance(turns!, 2 * Math.PI * r! * 1.35, wire! / 1000),
        rating: Math.max(0.05, 12 * (wire! / 1.6) ** 2 * 4),
      },
    }),
    coil: ({ length: l, radius: r, turns, core }) => ({
      center: [0, 0, 0],
      axis: [0, 1, 0],
      length: l!,
      radius: core ? r! * 1.35 : r!,
      turns: turns!,
      core: core === 0,
    }),
  },
  {
    type: 'magnet.wire',
    name: 'Hilo recto',
    keywords: 'conductor cable oersted corriente campo varilla',
    category: 'magnetism',
    params: [length('length', 'Largo', 0.6, [0]), length('radius', 'Radio', 0.012, [1, 2], true)],
    defaultMaterial: 'copper',
    mount: 'weld',
    shapes: ({ length: l, radius: r }) => [
      cylinder(r!, l!, [0, 0, 0], ALONG_X),
      ...[-1, 1].map((side) => cylinder(r! * 2, r! * 4, [side * l! * 0.48, 0, 0], ALONG_X)),
    ],
    electrical: ({ length: l, radius: r }) => ({
      ports: [sideways(polarity([l! / 2, 0, 0], [l! / -2, 0, 0], r! * 1.8))],
      // Algo de resistencia, para que una batería no se quede en cortocircuito.
      model: { kind: 'resistor', resistance: 0.2, power: 500 },
    }),
    current: ({ length: l, radius: r }) => ({
      from: [l! / 2, 0, 0],
      to: [l! / -2, 0, 0],
      radius: r!,
    }),
  },
  {
    type: 'magnet.compass',
    name: 'Brújula',
    keywords: 'norte aguja orientacion campo tierra iman',
    category: 'magnetism',
    params: [length('radius', 'Radio', 0.045, [0, 2], true)],
    defaultMaterial: 'brass',
    shapes: ({ radius: r }) => [cylinder(r!, r! * 0.35, [0, 0, 0])],
    mass: ({ radius: r }) => 600 * Math.PI * r! ** 2 * r! * 0.35,
    apparatus: ({ radius: r }) => ({ kind: 'compass', radius: r!, face: r! * 0.176 }),
  },
  {
    type: 'magnet.filings',
    name: 'Bandeja de limaduras',
    keywords: 'limaduras hierro campo lineas dibujo iman',
    category: 'magnetism',
    params: [width(0.5), length('depth', 'Fondo', 0.36, [2])],
    defaultMaterial: 'acrylic',
    // Todo a su medida: así se puede reducir entera.
    shapes: ({ width: w, depth: d }) => {
      const [rim, wall] = [d! * 0.04, d! * 0.022];
      return [
        box(w!, d! * 0.017, d!, [0, d! * 0.061, 0]),
        ...[-1, 1].map((side) => box(w!, rim, wall, [0, d! * 0.072, side * (d! - wall) * 0.5])),
        ...[-1, 1].map((side) => box(wall, rim, d!, [side * (w! - wall) * 0.5, d! * 0.072, 0])),
        ...[-1, 1].flatMap((x) =>
          [-1, 1].map((z) =>
            cylinder(wall, d! * 0.14, [x * (w! / 2 - wall * 1.5), d! * -0.011, z * d! * 0.467]),
          ),
        ),
      ];
    },
    apparatus: ({ width: w, depth: d }) => ({
      kind: 'filings',
      width: w! - d! * 0.055,
      depth: d! * 0.945,
      face: d! * 0.0728,
    }),
  },
  {
    type: 'magnet.teslameter',
    name: 'Teslámetro',
    keywords: 'gauss tesla campo magnetico medir hall sonda',
    category: 'magnetism',
    params: [height(0.2), length('reach', 'Varilla', 0.12, [0])],
    defaultMaterial: 'plastic',
    mount: 'weld',
    shapes: ({ height: h, reach }) => [
      box(h! * 0.6, h!, h! * 0.3, [0, 0, 0]),
      cylinder(h! * 0.025, reach!, [h! * 0.3 + reach! / 2, h! * 0.3, 0], ALONG_X),
      box(h! * 0.05, h! * 0.07, h! * 0.05, [h! * 0.3 + reach!, h! * 0.3, 0]),
    ],
    apparatus: ({ height: h, reach }) => ({
      kind: 'teslameter',
      tip: [h! * 0.3 + reach!, h! * 0.3, 0],
    }),
    panel: ({ height: h }) => ({
      position: [0, h! * 0.14, h! * 0.15 + 0.001],
      width: h! * 0.54,
      height: h! * 0.5,
      both: true,
    }),
  },
  {
    type: 'magnet.rotor',
    name: 'Rotor de bobina',
    keywords: 'motor generador dinamo casero bobina escobillas colector girar',
    category: 'magnetism',
    params: [
      length('radius', 'Radio', 0.03, [0, 2], true),
      length('height', 'Alto', 0.14, [1]),
      quantity('turns', 'Vueltas', '', 200, [1, 20_000]),
      quantity('wire', 'Grosor del hilo', 'mm', 0.5, [0.05, 10]),
    ],
    defaultMaterial: 'plastic-white',
    mount: 'weld',
    shapes: ({ radius: r, height: h }) => [
      box(r! * 2.2, h! * 0.12, r! * 2.2, [0, h! * -0.44, 0]),
      // Dos postes y el cojinete de arriba: entre ellos gira la bobina.
      ...[-1, 1].map((side) =>
        box(r! * 0.16, h! * 0.88, r! * 0.3, [0, h! * 0.06, side * r! * 1.02]),
      ),
      box(r! * 0.3, h! * 0.06, r! * 2.2, [0, h! * 0.47, 0]),
      cylinder(r! * 0.13, h! * 0.3, [0, h! * 0.65, 0]),
    ],
    spindle: { joint: 'hinge', seat: ({ height: h }) => h! / 2 },
    // Sin cables no gira: no lleva nada dentro que lo mueva.
    drive: () => ({ speed: 0, torque: 0 }),
    electrical: ({ radius: r, height: h, turns, wire }) => ({
      ports: [
        forwards(
          polarity(
            [r! * 0.7, h! * -0.44, r! * 1.12],
            [r! * -0.7, h! * -0.44, r! * 1.12],
            r! * 0.16,
          ),
        ),
      ],
      model: {
        kind: 'motor',
        voltage: 24,
        speed: 1,
        torque: 1,
        // Lo que gira y tira depende del imán que se le ponga al lado.
        winding: {
          turns: turns!,
          area: r! * 1.8 * (h! * 0.7),
          resistance: windingResistance(turns!, 2 * (r! * 1.8 + h! * 0.7), wire! / 1000),
        },
      },
    }),
  },
];
