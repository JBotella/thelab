import type { Vec3 } from '@/core/math';
import { ALONG_X, ALONG_Z, box, cylinder, forwards, height, polarity, terminal } from '../building';
import { quantity } from '../params';
import type { Control, PartDefinition } from '../types';

const BAR = 1e5;
const LITRE = 1e-3;
/** Parte de la energía del agua que acaba en corriente. */
const WHEEL_EFFICIENCY = 0.8;
/** m de cada una a su tamaño de serie: todo lo demás va en proporción. */
const HYDRO = 0.9;
const STEAM = 1.4;

/** Los volantes, entre la turbina y el generador: dónde están, y su radio y su grueso. */
export const FLYWHEELS = {
  'electric.hydro': { size: HYDRO, at: [-0.03, 0.1, 0], radius: 0.17, wide: 0.05 },
  'electric.steam': { size: STEAM, at: [0.31, -0.05, 0], radius: 0.15, wide: 0.05 },
} as const satisfies Record<string, { size: number; at: Vec3; radius: number; wide: number }>;
/** El hogar y la boca de la chimenea de la central de vapor. */
export const FIREBOX = { at: [-0.6, -0.5, 0.306], width: 0.28, height: 0.11 } as const;
export const CHIMNEY = { at: [-0.6, 0.7, 0], radius: 0.07 } as const;

const at = (s: number, x: number, y: number, z: number): Vec3 => [x * s, y * s, z * s];

const valve = (label: string): Control => ({
  label,
  unit: '%',
  default: 100,
  min: 0,
  max: 100,
  step: 5,
});

const output = [
  quantity('voltage', 'Tensión en vacío', 'V', 15, [0.1, 1000]),
  quantity('power', 'Potencia máxima', 'W', 1000, [1, 1_000_000]),
];

const flywheel = (type: keyof typeof FLYWHEELS, s: number) => {
  const wheel = FLYWHEELS[type];
  const [x, y, z] = wheel.at;
  return cylinder(wheel.radius * s, wheel.wide * s, at(s, x, y, z), ALONG_X);
};

/** Una rueda Pelton con su generador: el agua sale por una tobera y empuja las cucharas. */
const hydro: PartDefinition = {
  type: 'electric.hydro',
  name: 'Central de agua',
  keywords: 'hidroelectrica turbina pelton presa embalse salto generador energia renovable',
  category: 'electricity',
  params: [
    height(HYDRO),
    quantity('flow', 'Agua que pasa con 1 bar', 'L/s', 4, [0.01, 10_000]),
    ...output,
  ],
  defaultMaterial: 'steel',
  mount: 'weld',
  mass: ({ height: h }) => 90 * (h! / HYDRO) ** 3,
  shapes: ({ height: h }) => {
    const s = h! / HYDRO;
    return [
      box(1.3 * s, 0.08 * s, 0.7 * s, at(s, 0, -0.41, 0)),
      cylinder(0.35 * s, 0.22 * s, at(s, -0.35, 0.1, 0), ALONG_X),
      box(0.2 * s, 0.24 * s, 0.44 * s, at(s, -0.35, -0.26, 0)),
      // Por donde entra y por donde sale.
      cylinder(0.07 * s, 0.24 * s, at(s, -0.54, 0.1, 0), ALONG_X),
      cylinder(0.07 * s, 0.16 * s, at(s, -0.35, -0.27, 0.27), ALONG_Z),
      cylinder(0.03 * s, 0.5 * s, at(s, 0, 0.1, 0), ALONG_X),
      flywheel('electric.hydro', s),
      // El generador, su peana y su caja de bornes.
      cylinder(0.2 * s, 0.44 * s, at(s, 0.36, 0.1, 0), ALONG_X),
      box(0.4 * s, 0.3 * s, 0.3 * s, at(s, 0.36, -0.23, 0)),
      box(0.24 * s, 0.14 * s, 0.06 * s, at(s, 0.36, -0.22, 0.18)),
    ];
  },
  hydraulic: ({ height: h, flow, power }) => {
    const s = h! / HYDRO;
    return {
      mouths: [
        { ...terminal('a', 'entrada', at(s, -0.66, 0.1, 0), 0.055 * s), direction: [-1, 0, 0] },
        { ...terminal('b', 'salida', at(s, -0.35, -0.27, 0.35), 0.055 * s), direction: [0, 0, 1] },
      ],
      model: {
        kind: 'hydro',
        resistance: BAR / (flow! * LITRE) ** 2,
        efficiency: WHEEL_EFFICIENCY,
        power: power!,
      },
    };
  },
  electrical: ({ height: h, voltage, power }) => {
    const s = h! / HYDRO;
    return {
      ports: [forwards(polarity(at(s, 0.42, -0.22, 0.21), at(s, 0.3, -0.22, 0.21), 0.02 * s))],
      model: { kind: 'turbine', voltage: voltage!, power: power! },
    };
  },
  control: valve('Paso del agua'),
};

/** Caldera, turbina, condensador y generador: así son las de gas, las de carbón y las nucleares. */
const steam: PartDefinition = {
  type: 'electric.steam',
  name: 'Central de vapor',
  keywords: 'termica caldera turbina gas carbon nuclear generador co2 combustible energia',
  category: 'electricity',
  params: [
    height(STEAM),
    quantity('burner', 'Quemador', 'W', 8000, [100, 10_000_000]),
    quantity('water', 'Agua', 'L', 0.5, [0.1, 10_000]),
    quantity('celsius', 'Agua al empezar', '°C', 99, [1, 99]),
    quantity('limit', 'Presión de trabajo', 'bar', 10, [1, 100]),
    ...output,
  ],
  defaultMaterial: 'steel',
  mount: 'weld',
  mass: ({ height: h }) => 160 * (h! / STEAM) ** 3,
  shapes: ({ height: h }) => {
    const s = h! / STEAM;
    return [
      box(1.9 * s, 0.08 * s, 0.8 * s, at(s, 0, -0.66, 0)),
      // La caldera, con su hogar, su chimenea y la pantalla.
      cylinder(0.3 * s, 0.7 * s, at(s, -0.6, -0.27, 0)),
      cylinder(CHIMNEY.radius * s, 0.64 * s, at(s, -0.6, 0.38, 0)),
      box(
        (FIREBOX.width + 0.06) * s,
        (FIREBOX.height + 0.05) * s,
        0.06 * s,
        at(s, -0.6, -0.5, 0.275),
      ),
      box(0.44 * s, 0.28 * s, 0.06 * s, at(s, -0.6, -0.16, 0.29)),
      cylinder(0.04 * s, 0.4 * s, at(s, -0.18, -0.05, 0), ALONG_X),
      // La turbina, sobre el condensador que vuelve a hacer agua el vapor.
      cylinder(0.17 * s, 0.26 * s, at(s, 0.08, -0.05, 0), ALONG_X),
      box(0.26 * s, 0.46 * s, 0.36 * s, at(s, 0.08, -0.4, 0)),
      cylinder(0.03 * s, 0.3 * s, at(s, 0.32, -0.05, 0), ALONG_X),
      flywheel('electric.steam', s),
      cylinder(0.2 * s, 0.42 * s, at(s, 0.64, -0.05, 0), ALONG_X),
      box(0.36 * s, 0.42 * s, 0.3 * s, at(s, 0.64, -0.42, 0)),
      box(0.24 * s, 0.14 * s, 0.06 * s, at(s, 0.64, -0.4, 0.18)),
    ];
  },
  apparatus: ({ burner, water, celsius, limit, power }) => ({
    kind: 'steamPlant',
    burner: burner!,
    litres: water!,
    celsius: celsius!,
    limit: limit!,
    power: power!,
  }),
  panel: ({ height: h }) => {
    const s = h! / STEAM;
    return { position: at(s, -0.6, -0.16, 0.321), width: 0.42 * s, height: 0.26 * s };
  },
  electrical: ({ height: h, voltage, power }) => {
    const s = h! / STEAM;
    return {
      ports: [forwards(polarity(at(s, 0.7, -0.4, 0.21), at(s, 0.58, -0.4, 0.21), 0.02 * s))],
      model: { kind: 'turbine', voltage: voltage!, power: power! },
    };
  },
  control: valve('Quemador'),
};

export const plants: readonly PartDefinition[] = [hydro, steam];
