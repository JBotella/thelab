import { quatFromEuler, type Vec3 } from '@/core/math';
import { getMaterial } from '@/materials/catalog';
import { ALONG_X, box, cylinder, depth, height, placed, width } from '../building';
import { length, quantity } from '../params';
import type { ParamSpec, PartDefinition, PartParams } from '../types';

/** Los colores de la luz blanca que se siguen por separado, en nm: del rojo al violeta. */
export const WHITE = [660, 610, 580, 540, 495, 460, 420] as const;

/** Color para el que se calculan las lentes, en µm. */
const DESIGN = 0.55;

/** Todo se apoya de modo que el centro queda a esta altura, y así los rayos dan en el blanco. */
const axis = quantity('axis', 'Altura del centro', 'm', 0.2, [0.02, 5]);

const beams: readonly ParamSpec[] = [
  { ...quantity('rays', 'Rayos', '', 1, [1, 9]), integer: true },
  quantity('gap', 'Separación', 'm', 0.04, [0.005, 1]),
];
/** Uno al lado de otro, repartidos alrededor del centro. */
const origins = ({ width: w, rays, gap }: PartParams): Vec3[] =>
  Array.from({ length: rays! }, (_, i) => [w! / 2 + 0.001, 0, (i - (rays! - 1) / 2) * gap!]);

/** Más fino en una mesa, y siempre bastante menos que lo que hay entre uno y otro. */
const thinness = ({ size, gap }: PartParams) => Math.min(0.004, size! / 25, gap! / 8);

const housing = ({ width: w, size, axis: up, rays, gap }: PartParams) => {
  const across = Math.max(size!, (rays! - 1) * gap! + size! * 0.4);
  const top = Math.min(size! / 2, up!);
  return [
    box(w!, top * 2, across, [0, 0, 0]),
    ...(up! - top > 0.001
      ? [box(w! * 0.6, up! - top, across * 0.6, [0, (top + up!) / -2, 0])]
      : []),
  ];
};

const POINTER = { rays: 1, gap: 0.04 };
const eyeOf = ({ width: w }: PartParams): Vec3 => [w! * 0.56 + 0.001, 0, 0];

const lit = { label: 'Encendido', unit: '', default: 1, min: 0, max: 1, step: 1 } as const;

/** Lente de pie, con el eje a lo largo de X. `sign` es -1 si separa los rayos. */
function lens({ radius, focal, axis: up }: PartParams, sign: 1 | -1) {
  const { a, b } = getMaterial('glass').optical as { a: number; b: number };
  // Fórmula del fabricante de lentes: 1/f = (n − 1)·2/R. Una cara no puede ser más que media esfera.
  const curvature = Math.max(2 * (a + b / DESIGN ** 2 - 1) * focal!, radius! * 1.02);
  const sag = curvature - Math.sqrt(curvature ** 2 - radius! ** 2);
  const thin = radius! * 0.06;
  const edge = sign > 0 ? thin : thin + 2 * sag;
  const foot = Math.max(up! - radius!, radius! * 0.12);
  return [
    placed(
      { kind: 'lens', radius: radius!, edge, curvature: sign * curvature },
      [0, 0, 0],
      ALONG_X,
    ),
    box(radius! * 0.6, foot, radius! * 0.8, [0, -radius! - foot / 2, 0]),
  ];
}

const lensParams = [
  length('radius', 'Radio', 0.15, [1, 2], true),
  quantity('focal', 'Distancia focal', 'm', 0.8, [0.02, 50]),
  axis,
];

export const optics: readonly PartDefinition[] = [
  {
    type: 'optics.laser',
    name: 'Láser',
    keywords: 'rayo luz puntero haz',
    category: 'optics',
    params: [
      width(0.3),
      length('size', 'Grosor', 0.12, [1, 2]),
      quantity('wavelength', 'Longitud de onda', 'nm', 650, [400, 700]),
      {
        ...quantity('power', 'Potencia de cada rayo', 'W', 0.005, [0.0001, 1000]),
        ceiling: 10_000,
      },
      quantity('divergence', 'Apertura del haz', 'mrad', 1.5, [0, 50]),
      ...beams,
      axis,
    ],
    defaultMaterial: 'plastic',
    shapes: housing,
    control: lit,
    emitter: (params) => ({
      origins: origins(params),
      radius: thinness(params),
      wavelengths: [params.wavelength!],
      power: params.power!,
      divergence: params.divergence! / 1000,
    }),
  },
  {
    type: 'optics.thermometer',
    name: 'Termómetro láser',
    keywords: 'temperatura infrarrojos pirometro medir calor sin contacto pistola',
    category: 'optics',
    params: [
      width(0.24),
      length('size', 'Grosor', 0.12, [1, 2]),
      quantity('emissivity', 'Emisividad', '%', 95, [5, 100]),
      quantity('ratio', 'Óptica: distancia por cada metro de círculo', 'm', 30, [1, 300]),
      axis,
    ],
    defaultMaterial: 'plastic',
    shapes: (params) => [
      ...housing({ ...params, ...POINTER }),
      cylinder(params.size! * 0.3, params.width! * 0.12, [params.width! * 0.5, 0, 0], ALONG_X),
    ],
    control: lit,
    // El láser solo señala: quien mide es el sensor que lleva al lado.
    emitter: (params) => ({
      origins: [eyeOf(params)],
      radius: thinness({ ...params, ...POINTER }) * 0.6,
      wavelengths: [650],
    }),
    meter: (params) => ({
      kind: 'infrared',
      range: [-50, 1600],
      origin: eyeOf(params),
      emissivity: params.emissivity! / 100,
      ratio: params.ratio!,
      screen: {
        position: [0, 0, params.size! / 2 + 0.001],
        width: params.width! * 0.8,
        height: Math.min(params.size! / 2, params.axis!) * 1.6,
        both: true,
      },
    }),
  },
  {
    type: 'optics.lamp',
    name: 'Foco de luz blanca',
    keywords: 'rayo haz linterna arcoiris colores',
    category: 'optics',
    params: [width(0.3), length('size', 'Grosor', 0.16, [1, 2]), ...beams, axis],
    defaultMaterial: 'plastic-white',
    shapes: housing,
    control: lit,
    emitter: (params) => ({
      origins: origins(params),
      radius: thinness(params),
      wavelengths: WHITE,
    }),
  },
  {
    type: 'optics.mirror',
    name: 'Espejo',
    keywords: 'reflejo reflexion plano',
    category: 'optics',
    params: [{ ...width(0.02), label: 'Grosor' }, height(0.4), { ...depth(0.4), label: 'Ancho' }],
    defaultMaterial: 'mirror',
    shapes: ({ width: w, height: h, depth: d }) => [
      box(w!, h!, d!, [0, 0, 0]),
      box(Math.max(w! * 2, h! * 0.3), h! * 0.04, d! * 0.5, [0, h! * -0.48, 0]),
    ],
  },
  {
    type: 'optics.converging',
    name: 'Lente convergente',
    keywords: 'lupa convexa foco',
    category: 'optics',
    params: lensParams,
    defaultMaterial: 'glass',
    shapes: (params) => lens(params, 1),
    focal: ({ focal }) => focal!,
  },
  {
    type: 'optics.diverging',
    name: 'Lente divergente',
    keywords: 'concava miope gafas',
    category: 'optics',
    params: lensParams,
    defaultMaterial: 'glass',
    shapes: (params) => lens(params, -1),
    focal: ({ focal }) => -focal!,
  },
  {
    type: 'optics.prism',
    name: 'Prisma',
    keywords: 'arcoiris colores espectro triangular dispersion',
    category: 'optics',
    params: [length('side', 'Lado', 0.3, [0, 2]), height(0.4)],
    defaultMaterial: 'flint-glass',
    // Un rayo a lo largo de X entra por el centro de una cara, y dentro va paralelo a la base.
    shapes: ({ side, height: h }) => [
      placed(
        { kind: 'prism', side: side!, height: h! },
        [0, 0, side! / -4],
        quatFromEuler(0, Math.PI / 6, 0),
      ),
    ],
  },
];
