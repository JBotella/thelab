import { ALONG_Z, box, cylinder, height, placed, width } from '../building';
import { choice, length, quantity } from '../params';
import type { PartDefinition } from '../types';
import { CATHODES, ISOTOPES, SHIELDS } from './data';

const names = (list: readonly { readonly name: string }[]) => list.map(({ name }) => name);

export const quantum: readonly PartDefinition[] = [
  {
    type: 'quantum.source',
    name: 'Fuente radiactiva',
    keywords: 'radiactividad isotopo alfa beta gamma americio cobalto vida media',
    category: 'quantum',
    params: [
      length('radius', 'Radio', 0.03, [0, 2], true),
      choice('isotope', 'Isótopo', names(ISOTOPES)),
      quantity('kilobecquerels', 'Actividad', 'kBq', 37, [0.1, 1000]),
    ],
    defaultMaterial: 'brass',
    shapes: ({ radius: r }) => [
      box(r! * 2.4, r! * 0.5, r! * 2.4, [0, r! * -0.75, 0]),
      cylinder(r!, r! * 1.5, [0, r! * 0.25, 0]),
      box(r! * 2.4, r! * 1.1, r! * 0.2, [0, r! * -0.45, r! * 1.25]),
    ],
    control: {
      label: 'Preparar una nueva',
      unit: '',
      default: 0,
      min: 0,
      max: 1,
      step: 1,
      momentary: true,
    },
    apparatus: ({ radius: r, isotope, kilobecquerels }) => ({
      kind: 'source',
      isotope: isotope!,
      becquerels: kilobecquerels! * 1000,
      top: r!,
      radius: r!,
    }),
    panel: ({ radius: r }) => ({
      position: [0, r! * -0.45, r! * 1.36],
      width: r! * 2.2,
      height: r!,
    }),
  },
  {
    type: 'quantum.geiger',
    name: 'Contador Geiger',
    keywords: 'geiger radiactividad contador rayos medir clic',
    category: 'quantum',
    params: [height(0.24)],
    defaultMaterial: 'plastic',
    shapes: ({ height: h }) => [
      box(h! * 0.7, h! * 0.8, h! * 0.36, [h! * 0.35, h! * -0.1, 0]),
      // El tubo mira hacia la izquierda, a la altura de las fuentes.
      box(h! * 0.3, h! * 0.09, h! * 0.09, [h! * -0.1, h! * -0.3, 0]),
      placed(
        { kind: 'cylinder', radius: h! * 0.075, height: h! * 0.34 },
        [h! * -0.33, h! * -0.3, 0],
        [0, 0, Math.SQRT1_2, Math.SQRT1_2],
      ),
    ],
    apparatus: ({ height: h }) => ({
      kind: 'geiger',
      tip: [h! * -0.5, h! * -0.3, 0],
      window: h! * 0.07,
    }),
    panel: ({ height: h }) => ({
      position: [h! * 0.35, h! * 0.06, h! * 0.184],
      width: h! * 0.62,
      height: h! * 0.4,
      both: true,
    }),
  },
  {
    type: 'quantum.shield',
    swaps: 'material',
    name: 'Pantalla contra rayos',
    keywords: 'blindaje plomo papel aluminio radiactividad frenar pantalla',
    category: 'quantum',
    params: [
      height(0.14),
      choice('material', 'De', names(SHIELDS)),
      quantity('millimetres', 'Grosor', 'mm', 0.1, [0.02, 60]),
    ],
    defaultMaterial: 'plastic-white',
    shapes: ({ height: h, millimetres }) => {
      const thick = Math.max(h! * 0.03, millimetres! / 1000);
      return [
        box(thick, h! * 0.82, h! * 0.74, [0, h! * 0.09, 0]),
        box(thick + h! * 0.16, h! * 0.18, h! * 0.8, [0, h! * -0.41, 0]),
      ];
    },
    apparatus: ({ height: h, material, millimetres }) => ({
      kind: 'shield',
      material: material!,
      millimetres: millimetres!,
      height: h!,
      thick: Math.max(h! * 0.03, millimetres! / 1000),
    }),
  },
  {
    type: 'quantum.cloud',
    name: 'Cámara de niebla',
    keywords: 'niebla rastros particulas muon alfa beta cosmicos wilson',
    category: 'quantum',
    params: [width(0.5)],
    defaultMaterial: 'plastic',
    shapes: ({ width: w }) => [
      box(w!, w! * 0.14, w!, [0, w! * -0.09, 0]),
      ...[-1, 1].map((side) => box(w!, w! * 0.05, w! * 0.03, [0, w! * 0.005, side * w! * 0.485])),
      ...[-1, 1].map((side) =>
        box(w! * 0.03, w! * 0.05, w! * 0.94, [side * w! * 0.485, w! * 0.005, 0]),
      ),
    ],
    apparatus: ({ width: w }) => ({ kind: 'cloud', side: w! * 0.94, face: w! * -0.018 }),
    panel: ({ width: w }) => ({
      position: [0, w! * -0.09, w! * 0.502],
      width: w! * 0.6,
      height: w! * 0.11,
    }),
  },
  {
    type: 'quantum.slits',
    name: 'Doble rendija',
    keywords: 'doble rendija foton onda particula interferencia cuantica franjas',
    category: 'quantum',
    params: [
      width(1),
      quantity('gap', 'Entre rendijas', 'mm', 0.1, [0.03, 0.5]),
      quantity('wave', 'Longitud de onda', 'nm', 650, [380, 700]),
      choice('watched', 'Mirar por cuál pasa', ['No', 'Sí']),
    ],
    defaultMaterial: 'plastic',
    shapes: ({ width: w }) => [
      box(w!, w! * 0.03, w! * 0.26, [0, w! * -0.165, 0]),
      // El láser, la placa con las rendijas y la pantalla.
      box(w! * 0.2, w! * 0.08, w! * 0.08, [w! * -0.38, w! * -0.02, 0]),
      box(w! * 0.03, w! * 0.11, w! * 0.03, [w! * -0.38, w! * -0.105, 0]),
      box(w! * 0.012, w! * 0.2, w! * 0.16, [w! * -0.14, w! * -0.05, 0]),
      box(w! * 0.44, w! * 0.32, w! * 0.02, [w! * 0.27, w! * 0.02, w! * -0.08]),
      box(w! * 0.4, w! * 0.1, w! * 0.02, [w! * 0.27, w! * -0.1, w! * 0.11]),
    ],
    control: { label: 'Fotones', unit: '/s', default: 0, min: 0, max: 1000, step: 20 },
    apparatus: ({ width: w, gap, wave, watched }) => ({
      kind: 'slits',
      gap: gap!,
      wave: wave!,
      watched: watched === 1,
      width: w!,
    }),
    panel: ({ width: w }) => ({
      position: [w! * 0.27, w! * -0.1, w! * 0.1206],
      width: w! * 0.38,
      height: w! * 0.09,
    }),
  },
  {
    type: 'quantum.photocell',
    name: 'Célula fotoeléctrica',
    keywords: 'fotoelectrico einstein foton electron luz metal ultravioleta',
    category: 'quantum',
    params: [
      width(0.5),
      choice('metal', 'Metal', names(CATHODES)),
      quantity('light', 'Brillo', '%', 50, [0, 100]),
    ],
    defaultMaterial: 'plastic',
    shapes: ({ width: w }) => [
      box(w!, w! * 0.06, w! * 0.4, [0, w! * -0.27, 0]),
      placed(
        { kind: 'cylinder', radius: w! * 0.05, height: w! * 0.18 },
        [w! * -0.36, w! * 0.02, 0],
        [0, 0, Math.SQRT1_2, Math.SQRT1_2],
      ),
      box(w! * 0.04, w! * 0.24, w! * 0.04, [w! * -0.38, w! * -0.13, 0]),
      ...[-1, 1].map((side) =>
        cylinder(w! * 0.03, w! * 0.03, [w! * (0.17 + side * 0.2), w! * -0.225, 0]),
      ),
      box(w! * 0.7, w! * 0.17, w! * 0.02, [w! * 0.05, w! * -0.17, w! * 0.19]),
      cylinder(w! * 0.012, w! * 0.02, [w! * 0.36, w! * -0.03, w! * 0.03], ALONG_Z),
    ],
    control: { label: 'Color de la luz', unit: 'nm', default: 650, min: 200, max: 700, step: 10 },
    apparatus: ({ width: w, metal, light }) => ({
      kind: 'photocell',
      metal: metal!,
      light: light! / 100,
      width: w!,
    }),
    panel: ({ width: w }) => ({
      position: [w! * 0.05, w! * -0.17, w! * 0.2006],
      width: w! * 0.68,
      height: w! * 0.155,
    }),
  },
];
