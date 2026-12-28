import type { Vec3 } from '@/core/math';
import { cylinder, placed } from '../building';
import { choice, length, quantity } from '../params';
import { globe } from './globe';
import type { ParamSpec, PartDefinition, PartParams } from '../types';

/** kg */
const SUN = 1.98847e30;
const EARTH = 5.9722e24;
const MOON = 7.342e22;

/** Aspecto de un planeta: colores de sus franjas, lo revueltas que están y si lleva anillos. */
export interface PlanetLook {
  readonly name: string;
  /** [rojo, verde, azul] de 0 a 1. */
  readonly colors: readonly [Vec3, Vec3];
  /** Franjas de un polo a otro; 0, manchas sin orden. */
  readonly bands: number;
  readonly rings?: boolean;
  /** Foto de su superficie, en `public/planetas`. Sin ella, se dibuja con los colores. */
  readonly map?: string;
  /** Color de su aire, que se ve en el borde, y si lleva nubes. */
  readonly air?: Vec3;
  readonly clouds?: boolean;
}

/** El orden se guarda en las partidas: lo nuevo va al final. */
export const PLANET_LOOKS: readonly PlanetLook[] = [
  {
    name: 'Como la Tierra',
    map: 'tierra',
    air: [0.35, 0.62, 1],
    clouds: true,
    colors: [
      [0.06, 0.2, 0.48],
      [0.28, 0.42, 0.2],
    ],
    bands: 0,
  },
  {
    name: 'Como Mercurio',
    map: 'mercurio',
    colors: [
      [0.42, 0.39, 0.36],
      [0.62, 0.58, 0.53],
    ],
    bands: 0,
  },
  {
    name: 'Como Venus',
    map: 'venus',
    air: [0.95, 0.85, 0.6],
    colors: [
      [0.86, 0.7, 0.4],
      [0.96, 0.87, 0.66],
    ],
    bands: 5,
  },
  {
    name: 'Como Marte',
    map: 'marte',
    air: [0.85, 0.6, 0.45],
    colors: [
      [0.68, 0.28, 0.12],
      [0.86, 0.5, 0.28],
    ],
    bands: 0,
  },
  {
    name: 'Como Júpiter',
    map: 'jupiter',
    colors: [
      [0.68, 0.45, 0.28],
      [0.95, 0.86, 0.72],
    ],
    bands: 12,
  },
  {
    name: 'Como Saturno',
    map: 'saturno',
    colors: [
      [0.8, 0.67, 0.42],
      [0.95, 0.87, 0.65],
    ],
    bands: 9,
    rings: true,
  },
  {
    name: 'Como Urano',
    map: 'urano',
    colors: [
      [0.5, 0.8, 0.86],
      [0.66, 0.9, 0.92],
    ],
    bands: 3,
  },
  {
    name: 'Como Neptuno',
    map: 'neptuno',
    colors: [
      [0.14, 0.27, 0.8],
      [0.3, 0.5, 0.95],
    ],
    bands: 5,
  },
];
/** Aspecto de una luna. Como el de los planetas, lo nuevo va al final. */
const MOONS: readonly (readonly [name: string, low: Vec3, high: Vec3, map?: string])[] = [
  ['Como la Luna', [0.42, 0.42, 0.43], [0.72, 0.71, 0.69], 'luna'],
  ['Como Ío', [0.72, 0.5, 0.16], [0.95, 0.88, 0.5]],
  ['Como Europa', [0.62, 0.5, 0.38], [0.92, 0.89, 0.82]],
  ['Como Ganimedes', [0.36, 0.32, 0.27], [0.68, 0.64, 0.58]],
  ['Como Calisto', [0.2, 0.18, 0.15], [0.5, 0.46, 0.4]],
  ['Como Titán', [0.78, 0.52, 0.18], [0.9, 0.68, 0.3]],
  ['Como Fobos', [0.3, 0.26, 0.23], [0.48, 0.43, 0.38]],
  ['Helada', [0.74, 0.78, 0.82], [0.95, 0.96, 0.98]],
];
export const MOON_LOOKS: readonly PlanetLook[] = MOONS.map(([name, low, high, map]) => ({
  name,
  colors: [low, high],
  bands: 0,
  ...(map ? { map } : {}),
}));

const COMET_LOOK: PlanetLook = {
  name: 'Cometa',
  colors: [
    [0.55, 0.62, 0.66],
    [0.85, 0.92, 0.95],
  ],
  bands: 0,
};

/** Lo que dura una estrella depende de su masa, y también su color: esta es su temperatura, en K. */
const starKelvin = (suns: number) => Math.min(40_000, Math.max(2600, 5772 * suns ** 0.52));

const ball = (radius: number) => [placed({ kind: 'sphere', radius }, [0, 0, 0])];
const size = (value: number): ParamSpec => ({
  ...length('radius', 'Tamaño en la mesa', value, [0, 1, 2], true),
  max: 0.5,
});
const LAUNCH = [
  quantity('speed', 'Velocidad (100: en círculo)', '%', 100, [0, 200]),
  quantity('tilt', 'Inclinación de la órbita', '°', 0, [0, 180]),
];
const launchOf = ({ speed, tilt }: PartParams) => ({
  share: speed! / 100,
  tilt: (tilt! * Math.PI) / 180,
});

const table: PartDefinition = {
  type: 'astronomy.table',
  name: 'Mesa de órbitas',
  keywords: 'gravedad gravitacion sistema solar planetas espacio universo kepler newton',
  category: 'astronomy',
  params: [
    { ...length('radius', 'Radio', 1.2, [0, 2], true), min: 0.2, max: 5 },
    { ...length('height', 'Alto', 0.75, [1]), min: 0.05, max: 2 },
    quantity('span', 'Del centro al borde, en millones de km', '', 300, [0.05, 20_000]),
    choice('sizes', 'Tamaño de los astros', ['Ampliados, para verlos', 'A escala, con un aro']),
    quantity('rate', 'En un segundo pasan', 'días', 20, [0.001, 10_000]),
  ],
  defaultMaterial: 'plastic-white',
  shapes: ({ radius: r, height: h }) => [
    cylinder(r!, h! * 0.1, [0, h! * 0.45, 0]),
    cylinder(r! * 0.12, h! * 0.84, [0, h! * -0.02, 0]),
    cylinder(r! * 0.55, h! * 0.06, [0, h! * -0.47, 0]),
  ],
  // De piedra.
  mass: ({ radius }) => 400 * radius! ** 2,
  orrery: ({ radius, height, span, rate, sizes }) => ({
    radius: radius!,
    top: height! / 2,
    plane: height! / 2 + radius! * 0.28,
    span: span! * 1e9,
    rate: rate!,
    toScale: sizes === 1,
  }),
  control: { label: 'Ritmo del tiempo', unit: '×', default: 1, min: 0, max: 10, step: 0.1 },
};

const star: PartDefinition = {
  type: 'astronomy.star',
  name: 'Estrella',
  keywords: 'sol astro luz enana gigante doble',
  category: 'astronomy',
  params: [quantity('mass', 'Masa', 'soles', 1, [0.08, 60]), size(0.09), ...LAUNCH],
  defaultMaterial: 'plastic',
  shapes: ({ radius }) => ball(radius!),
  celestial: (params) => ({
    kind: 'star',
    mass: params.mass! * SUN,
    radius: 6.957e8 * params.mass! ** 0.8,
    kelvin: starKelvin(params.mass!),
    ...launchOf(params),
  }),
};

/** m. Uno rocoso crece despacio al ganar masa; a partir de Saturno, ya casi nada. */
const planetRadius = (earths: number) =>
  Math.min(7e7, 6.371e6 * earths ** (earths < 2 ? 0.28 : 0.5));

const planet: PartDefinition = {
  type: 'astronomy.planet',
  name: 'Planeta',
  keywords: 'tierra marte jupiter saturno venus mercurio urano neptuno mundo astro',
  category: 'astronomy',
  params: [
    quantity('mass', 'Masa', 'Tierras', 1, [0.0001, 4000]),
    choice(
      'look',
      'Aspecto',
      PLANET_LOOKS.map(({ name }) => name),
    ),
    size(0.035),
    ...LAUNCH,
  ],
  defaultMaterial: 'plastic',
  shapes: ({ radius }) => ball(radius!),
  celestial: (params) => ({
    kind: 'planet',
    mass: params.mass! * EARTH,
    radius: planetRadius(params.mass!),
    look: PLANET_LOOKS[params.look!]!,
    ...launchOf(params),
  }),
};

const moon: PartDefinition = {
  type: 'astronomy.moon',
  name: 'Luna',
  keywords: 'satelite marea eclipse fase astro',
  category: 'astronomy',
  params: [
    quantity('mass', 'Masa', 'Lunas', 1, [0.00000001, 1000]),
    choice(
      'look',
      'Aspecto',
      MOON_LOOKS.map(({ name }) => name),
    ),
    size(0.02),
    ...LAUNCH,
    quantity('away', 'A su planeta, en millones de km (0: como en la mesa)', '', 0, [0, 100]),
  ],
  defaultMaterial: 'plastic',
  shapes: ({ radius }) => ball(radius!),
  celestial: (params) => ({
    kind: 'planet',
    mass: params.mass! * MOON,
    radius: 1.737e6 * params.mass! ** 0.33,
    look: MOON_LOOKS[params.look!]!,
    away: params.away! * 1e9,
    ...launchOf(params),
  }),
};

const comet: PartDefinition = {
  type: 'astronomy.comet',
  name: 'Cometa',
  keywords: 'cola hielo halley asteroide elipse astro',
  category: 'astronomy',
  params: [
    quantity('mass', 'Masa, en billones de toneladas', '', 0.2, [0.0001, 1000]),
    size(0.015),
    quantity('speed', 'Velocidad (100: en círculo)', '%', 35, [0, 200]),
    quantity('tilt', 'Inclinación de la órbita', '°', 0, [0, 180]),
  ],
  defaultMaterial: 'plastic-white',
  shapes: ({ radius }) => ball(radius!),
  celestial: (params) => ({
    kind: 'comet',
    mass: params.mass! * 1e15,
    radius: 5500 * (params.mass! / 0.2) ** (1 / 3),
    look: COMET_LOOK,
    ...launchOf(params),
  }),
};

export const astronomy: readonly PartDefinition[] = [table, star, planet, moon, comet, globe];
