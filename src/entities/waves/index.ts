import { ALONG_X, ALONG_Z, box, cylinder, height, placed, width } from '../building';
import { choice, length, quantity } from '../params';
import type { PartDefinition } from '../types';

/** El orden se guarda en las partidas. */
const SCENES = [
  { name: 'Una fuente', scene: 'point' },
  { name: 'Dos fuentes', scene: 'pair' },
  { name: 'Olas rectas', scene: 'plane' },
  { name: 'Una rendija', scene: 'slit' },
  { name: 'Dos rendijas', scene: 'slits' },
  { name: 'Un escalón', scene: 'shelf' },
  { name: 'Un espejo curvo', scene: 'mirror' },
] as const;

const frequency = (label: string, value: number, max: number, step: number) => ({
  label,
  unit: 'Hz',
  default: value,
  min: 0,
  max,
  step,
});

export const waves: readonly PartDefinition[] = [
  {
    type: 'wave.fork',
    name: 'Diapasón',
    keywords: 'diapason nota sonido musica la 440 batido resonancia',
    category: 'waves',
    params: [height(0.22), quantity('pitch', 'Nota', 'Hz', 440, [50, 2000])],
    defaultMaterial: 'steel',
    shapes: ({ height: h }) => [
      // La caja de madera de verdad lo hace sonar más fuerte.
      box(h! * 0.8, h! * 0.3, h! * 0.4, [0, h! * -0.35, 0]),
      cylinder(h! * 0.025, h! * 0.22, [0, h! * -0.1, 0]),
      box(h! * 0.17, h! * 0.05, h! * 0.05, [0, h! * 0.02, 0]),
      ...[-1, 1].map((side) =>
        box(h! * 0.035, h! * 0.46, h! * 0.05, [side * h! * 0.0675, h! * 0.27, 0]),
      ),
      box(h! * 0.5, h! * 0.2, h! * 0.01, [0, h! * -0.35, h! * 0.2]),
    ],
    mass: ({ height: h }) => 60 * h! ** 3 + 0.2,
    control: { label: 'Golpear', unit: '', default: 0, min: 0, max: 1, step: 1, momentary: true },
    apparatus: ({ height: h, pitch }) => ({ kind: 'fork', pitch: pitch!, reach: h! * 0.3 }),
    panel: ({ height: h }) => ({
      position: [0, h! * -0.35, h! * 0.206],
      width: h! * 0.48,
      height: h! * 0.18,
    }),
  },
  {
    type: 'wave.speaker',
    name: 'Altavoz con generador',
    keywords: 'altavoz sonido tono nota sirena frecuencia generador',
    category: 'waves',
    params: [
      length('size', 'Lado', 0.16, [0, 1, 2]),
      quantity('level', 'Volumen', '%', 100, [1, 100]),
    ],
    defaultMaterial: 'wood',
    mount: 'weld',
    shapes: ({ size: s }) => [
      box(s!, s!, s! * 0.7, [0, 0, 0]),
      cylinder(s! * 0.4, s! * 0.04, [0, s! * 0.06, s! * 0.36], ALONG_Z),
    ],
    mass: ({ size: s }) => 300 * s! ** 3,
    control: frequency('Nota', 0, 2000, 5),
    apparatus: ({ size: s, level }) => ({ kind: 'speaker', level: level!, face: s! * 0.38 }),
    panel: ({ size: s }) => ({
      position: [0, s! * -0.41, s! * 0.356],
      width: s! * 0.6,
      height: s! * 0.14,
    }),
  },
  {
    type: 'wave.microphone',
    name: 'Micrófono con osciloscopio',
    keywords: 'microfono osciloscopio sonido decibelios medir nota onda',
    category: 'waves',
    params: [height(0.36)],
    defaultMaterial: 'plastic-white',
    shapes: ({ height: h }) => [
      box(h! * 0.75, h! * 0.06, h! * 0.4, [0, h! * -0.47, 0]),
      box(h! * 0.75, h! * 0.5, h! * 0.06, [0, h! * -0.19, h! * -0.1]),
      cylinder(h! * 0.02, h! * 0.36, [0, h! * 0.22, h! * -0.1]),
      cylinder(h! * 0.05, h! * 0.16, [0, h! * 0.42, h! * -0.04], ALONG_Z),
    ],
    apparatus: ({ height: h }) => ({ kind: 'microphone', tip: [0, h! * 0.42, h! * 0.04] }),
    panel: ({ height: h }) => ({
      position: [0, h! * -0.19, h! * -0.066],
      width: h! * 0.7,
      height: h! * 0.45,
    }),
  },
  {
    type: 'wave.string',
    name: 'Cuerda vibrante',
    keywords: 'cuerda vibrar guitarra armonicos onda estacionaria melde',
    category: 'waves',
    params: [
      length('length', 'Largo', 1.2, [0]),
      quantity('tension', 'Tensión', 'N', 10, [0.5, 500]),
      quantity('density', 'Peso de cada metro', 'g', 5, [0.1, 100]),
    ],
    defaultMaterial: 'aluminium',
    shapes: ({ length: l }) => [
      box(l! * 1.12, l! * 0.02, l! * 0.12, [0, l! * -0.1, 0]),
      box(l! * 0.05, l! * 0.14, l! * 0.08, [l! * 0.525, l! * -0.03, 0]),
      box(l! * 0.05, l! * 0.14, l! * 0.08, [l! * -0.525, l! * -0.03, 0]),
      box(l! * 0.24, l! * 0.07, l! * 0.01, [l! * -0.36, l! * -0.055, l! * 0.05]),
    ],
    control: frequency('Vibrador', 0, 120, 0.5),
    apparatus: ({ length: l, tension, density }) => ({
      kind: 'string',
      length: l!,
      tension: tension!,
      density: density!,
    }),
    panel: ({ length: l }) => ({
      position: [l! * -0.36, l! * -0.055, l! * 0.056],
      width: l! * 0.22,
      height: l! * 0.062,
    }),
  },
  {
    type: 'wave.tube',
    name: 'Tubo que resuena',
    keywords: 'tubo resonancia kundt organo flauta velocidad sonido embolo',
    category: 'waves',
    params: [length('length', 'Largo', 0.8, [0]), length('radius', 'Radio', 0.03, [1, 2], true)],
    defaultMaterial: 'acrylic',
    shapes: ({ length: l, radius: r }) => [
      placed({ kind: 'tube', radius: r!, innerRadius: r! * 0.9, height: l! }, [0, 0, 0], ALONG_X),
      ...[-0.4, 0.4].map((x) => box(r! * 0.6, r! * 1.4, r! * 2.2, [l! * x, r! * -1.6, 0])),
      box(r! * 5, r! * 1.7, r! * 0.2, [0, r! * -1.4, r! * 1.05]),
      box(l! * 0.84, r! * 0.2, r! * 2.2, [0, r! * -2.3, 0]),
    ],
    control: {
      label: 'Aire dentro',
      unit: '%',
      default: 100,
      min: 2,
      max: 100,
      step: 1,
    },
    apparatus: ({ length: l, radius: r }) => ({ kind: 'tube', length: l!, radius: r! * 0.9 }),
    panel: ({ radius: r }) => ({
      position: [0, r! * -1.4, r! * 1.16],
      width: r! * 4.8,
      height: r! * 1.55,
    }),
  },
  {
    type: 'wave.tank',
    name: 'Cubeta de ondas',
    keywords: 'olas agua ondas interferencia difraccion refraccion rendija',
    category: 'waves',
    params: [
      width(0.72),
      choice(
        'scene',
        'En el agua',
        SCENES.map(({ name }) => name),
      ),
    ],
    defaultMaterial: 'acrylic',
    shapes: ({ width: w }) => {
      const [d, rim] = [(w! * 2) / 3, w! * 0.012];
      return [
        box(w!, rim, d, [0, 0, 0]),
        ...[-1, 1].map((side) => box(w!, w! * 0.04, rim, [0, w! * 0.02, (side * (d - rim)) / 2])),
        ...[-1, 1].map((side) => box(rim, w! * 0.04, d, [(side * (w! - rim)) / 2, w! * 0.02, 0])),
        ...[-1, 1].flatMap((x) =>
          [-1, 1].map((z) =>
            box(rim * 2, w! * 0.1, rim * 2, [x * w! * 0.47, w! * -0.05, z * d * 0.46]),
          ),
        ),
        box(w! * 0.3, w! * 0.09, rim, [0, w! * -0.03, d / 2 + rim * 0.5]),
      ];
    },
    control: frequency('Frecuencia', 6, 10, 0.5),
    apparatus: ({ width: w, scene }) => ({
      kind: 'tank',
      scene: SCENES[scene!]!.scene,
      width: w! * 0.97,
      cell: (w! * 0.97) / 150,
      face: w! * 0.02,
    }),
    panel: ({ width: w }) => ({
      position: [0, w! * -0.03, w! / 3 + w! * 0.0126],
      width: w! * 0.28,
      height: w! * 0.08,
    }),
  },
];
