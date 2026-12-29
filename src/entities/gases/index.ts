import { ALONG_X, box, cylinder, height, placed } from '../building';
import { choice, length, quantity } from '../params';
import type { Control, GasKind, PartDefinition } from '../types';

/** El orden se guarda en las partidas. */
const GASES: readonly { readonly name: string; readonly gas: GasKind }[] = [
  { name: 'Helio', gas: 'helium' },
  { name: 'Hidrógeno', gas: 'hydrogen' },
  { name: 'Aire', gas: 'air' },
  { name: 'CO₂', gas: 'carbonic' },
];
const gas = choice(
  'gas',
  'Gas',
  GASES.map(({ name }) => name),
);

const percent = (label: string, value: number, min = 0): Control => ({
  label,
  unit: '%',
  default: value,
  min,
  max: 100,
  step: 5,
});

/** Grosor del plato y de la pared de una campana. */
const jar = (r: number) => ({ plate: r * 0.12, wall: Math.max(0.004, r * 0.03) });

/** Volumen en L de un cilindro. */
const litresOf = (r: number, l: number) => Math.PI * r ** 2 * l * 1000;

export const gases: readonly PartDefinition[] = [
  {
    type: 'gas.belljar',
    name: 'Campana de vacío',
    keywords: 'vacio bomba presion aire campana vidrio hervir',
    category: 'gases',
    params: [
      length('radius', 'Radio', 0.18, [0, 2], true),
      height(0.5),
      choice('start', 'Al empezar', ['Con aire', 'Sin aire']),
    ],
    defaultMaterial: 'glass',
    shapes: ({ radius: r, height: h }) => {
      const { plate, wall } = jar(r!);
      const tall = h! - plate - wall;
      return [
        cylinder(r! * 1.12, plate, [0, (plate - h!) / 2, 0]),
        placed({ kind: 'tube', radius: r!, innerRadius: r! - wall, height: tall }, [
          0,
          (plate - wall) / 2,
          0,
        ]),
        cylinder(r!, wall, [0, (h! - wall) / 2, 0]),
        box(r! * 0.94, r! * 0.36, r! * 0.05, [0, r! * 0.18 - h! / 2, r! * 1.14]),
      ];
    },
    mass: ({ radius: r, height: h }) => 2500 * 2 * Math.PI * r! * h! * jar(r!).wall + 2,
    control: { label: 'Bomba', unit: '', default: 0, min: 0, max: 1, step: 1 },
    apparatus: ({ radius: r, height: h, start }) => {
      const { plate, wall } = jar(r!);
      return {
        kind: 'belljar',
        radius: r! - wall,
        bottom: plate - h! / 2,
        top: h! / 2 - wall,
        start: start ? 0.0012 : 1,
        flow: 0.004,
      };
    },
    panel: ({ radius: r, height: h }) => ({
      position: [0, r! * 0.18 - h! / 2, r! * 1.172],
      width: r! * 0.88,
      height: r! * 0.31,
    }),
  },
  {
    type: 'gas.syringe',
    name: 'Jeringa tapada',
    keywords: 'jeringa embolo boyle presion volumen comprimir gas',
    category: 'gases',
    params: [length('radius', 'Radio', 0.025, [1, 2], true), length('length', 'Largo', 0.2, [0])],
    defaultMaterial: 'acrylic',
    mount: 'weld',
    shapes: ({ radius: r, length: l }) => [
      placed({ kind: 'tube', radius: r!, innerRadius: r! * 0.9, height: l! }, [0, 0, 0], ALONG_X),
      cylinder(r! * 0.9, l! * 0.03, [l! * -0.485, 0, 0], ALONG_X),
      ...[-0.36, 0.36].map((x) => box(l! * 0.05, r! * 0.5, r! * 1.6, [l! * x, r! * -1.2, 0])),
      box(l!, r! * 0.2, r! * 2, [0, r! * -1.5, 0]),
      box(l! * 0.46, r! * 1.1, r! * 0.2, [0, r! * -1.05, r! * 1.05]),
    ],
    control: percent('Émbolo', 50, 10),
    apparatus: ({ radius: r, length: l }) => ({
      kind: 'syringe',
      radius: r! * 0.9,
      length: l! * 0.97,
      capacity: litresOf(r! * 0.9, l! * 0.97),
      area: Math.PI * (r! * 0.9) ** 2,
    }),
    panel: ({ radius: r, length: l }) => ({
      position: [0, r! * -1.05, r! * 1.16],
      width: l! * 0.44,
      height: r!,
    }),
  },
  {
    type: 'gas.bottle',
    name: 'Bombona',
    keywords: 'bombona botella gas helio hinchar globo presion',
    category: 'gases',
    params: [
      length('radius', 'Radio', 0.07, [0, 2], true),
      height(0.5),
      gas,
      quantity('bar', 'Presión al empezar', 'bar', 150, [2, 300]),
    ],
    defaultMaterial: 'steel',
    shapes: ({ radius: r, height: h }) => [
      cylinder(r!, h! * 0.74, [0, h! * -0.13, 0]),
      placed({ kind: 'cone', radius: r!, height: h! * 0.12 }, [0, h! * 0.3, 0]),
      cylinder(r! * 0.26, h! * 0.2, [0, h! * 0.38, 0]),
      box(r! * 1.1, r! * 0.24, r! * 0.24, [0, h! * 0.41, 0]),
      cylinder(r! * 0.12, h! * 0.03, [0, h! * 0.485, 0]),
      box(r! * 1.3, h! * 0.16, r! * 0.1, [0, h! * -0.1, r!]),
    ],
    control: percent('Llave', 0),
    runs: true,
    apparatus: ({ radius: r, height: h, gas: kind, bar }) => ({
      kind: 'bottle',
      gas: GASES[kind!]!.gas,
      litres: litresOf(r! * 0.92, h! * 0.76),
      bar: bar!,
      mouth: [0, h! / 2, 0],
    }),
    panel: ({ radius: r, height: h }) => ({
      position: [0, h! * -0.1, r! * 1.056],
      width: r! * 1.2,
      height: h! * 0.14,
    }),
  },
  {
    type: 'gas.steam',
    name: 'Máquina de vapor',
    keywords: 'vapor caldera watt motor piston locomotora carbon',
    category: 'gases',
    params: [
      height(0.4),
      quantity('bore', 'Diámetro del cilindro', 'mm', 30, [5, 500]),
      quantity('stroke', 'Carrera', 'mm', 50, [5, 1000]),
      quantity('power', 'Quemador', 'W', 1500, [50, 1_000_000]),
      quantity('water', 'Agua', 'mL', 300, [50, 100_000]),
      quantity('celsius', 'Agua al empezar', '°C', 95, [1, 99]),
      quantity('limit', 'Válvula de seguridad', 'bar', 3, [0.2, 12]),
    ],
    defaultMaterial: 'brass',
    mount: 'weld',
    shapes: ({ height: h }) => [
      box(h! * 1.3, h! * 0.06, h! * 0.6, [h! * -0.32, h! * -0.47, 0]),
      // La caldera, con su hogar debajo y su chimenea.
      box(h! * 0.44, h! * 0.14, h! * 0.44, [h! * -0.62, h! * -0.37, 0]),
      cylinder(h! * 0.19, h! * 0.5, [h! * -0.62, h! * -0.05, 0]),
      cylinder(h! * 0.05, h! * 0.34, [h! * -0.62, h! * 0.33, 0]),
      // El bloque del cilindro y el cojinete del eje.
      box(h! * 0.3, h! * 0.5, h! * 0.3, [0, h! * -0.19, 0]),
      cylinder(h! * 0.03, h! * 0.4, [h! * -0.3, h! * 0.0, 0], ALONG_X),
      cylinder(h! * 0.09, h! * 0.12, [0, h! * 0.12, 0]),
      cylinder(h! * 0.035, h! * 0.32, [0, h! * 0.34, 0]),
      box(h! * 0.36, h! * 0.2, h! * 0.03, [h! * -0.62, h! * -0.02, h! * 0.19]),
    ],
    spindle: { joint: 'hinge', seat: ({ height: h }) => h! * 0.18 },
    drive: () => ({ speed: 0, torque: 0 }),
    control: percent('Quemador', 100),
    runs: true,
    apparatus: ({ bore, stroke, power, water, celsius, limit }) => ({
      kind: 'steam',
      // De doble efecto: el vapor empuja a la ida y a la vuelta.
      displacement: 2 * Math.PI * (bore! / 2000) ** 2 * (stroke! / 1000),
      power: power!,
      litres: water! / 1000,
      celsius: celsius!,
      limit: limit!,
    }),
    panel: ({ height: h }) => ({
      position: [h! * -0.62, h! * -0.02, h! * 0.206],
      width: h! * 0.34,
      height: h! * 0.18,
    }),
  },
  {
    type: 'gas.particles',
    name: 'Caja de moléculas',
    keywords: 'moleculas gas temperatura presion cinetica maxwell particulas',
    category: 'gases',
    params: [length('side', 'Lado', 0.3, [0, 1, 2]), gas],
    defaultMaterial: 'glass',
    shapes: ({ side: s }) => {
      const [out, thick] = [s! / 2, s! * 0.02];
      return [
        box(s!, thick, s!, [0, -out + thick / 2, 0]),
        box(s!, thick, s!, [0, out - thick / 2, 0]),
        ...[-1, 1].map((side) => box(thick, s! * 0.96, s!, [side * (out - thick / 2), 0, 0])),
        ...[-1, 1].map((side) =>
          box(s! * 0.96, s! * 0.96, thick, [0, 0, side * (out - thick / 2)]),
        ),
        box(s! * 0.7, s! * 0.02, s! * 0.5, [0, out + s! * 0.01, 0]),
      ];
    },
    control: {
      label: 'Temperatura',
      unit: '°C',
      default: 20,
      min: -250,
      max: 1000,
      step: 10,
    },
    apparatus: ({ side: s, gas: kind }) => ({
      kind: 'particles',
      side: s! * 0.96,
      gas: GASES[kind!]!.gas,
    }),
    panel: ({ side: s }) => ({
      position: [0, s! * 0.5 + s! * 0.2, s! * 0.05],
      width: s! * 0.7,
      height: s! * 0.36,
    }),
  },
];
