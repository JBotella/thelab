import { ALONG_Z, box, cylinder, height, width } from '../building';
import { choice, quantity } from '../params';
import type { PartDefinition } from '../types';
import { FRAMES, STRENGTHS } from './data';

const names = (list: readonly { readonly name: string }[]) => list.map(({ name }) => name);

export const ground: readonly PartDefinition[] = [
  {
    type: 'ground.press',
    name: 'Prensa de ensayos',
    keywords: 'prensa traccion compresion estirar aplastar romper resistencia materiales probeta',
    category: 'ground',
    params: [
      height(1),
      choice('material', 'Probeta', names(STRENGTHS)),
      choice('way', 'Qué hace', ['Estirar', 'Aplastar']),
    ],
    defaultMaterial: 'steel',
    shapes: ({ height: h }) => [
      box(h! * 0.62, h! * 0.12, h! * 0.4, [0, h! * -0.44, 0]),
      ...[-1, 1].map((side) => cylinder(h! * 0.025, h! * 0.8, [side * h! * 0.2, h! * 0.02, 0])),
      box(h! * 0.5, h! * 0.08, h! * 0.16, [0, h! * 0.46, 0]),
      cylinder(h! * 0.03, h! * 0.1, [0, h! * -0.33, 0]),
      box(h! * 0.32, h! * 0.24, h! * 0.02, [h! * 0.42, h! * -0.1, h! * 0.05]),
      box(h! * 0.05, h! * 0.3, h! * 0.04, [h! * 0.285, h! * -0.25, h! * 0.03]),
    ],
    runs: true,
    control: { label: 'Avance', unit: 'mm/min', default: 20, min: 1, max: 201, step: 10 },
    apparatus: ({ height: h, material, way }) => ({
      kind: 'press',
      material: material!,
      pulls: !way,
      height: h!,
    }),
    panel: ({ height: h }) => ({
      position: [h! * 0.42, h! * -0.1, h! * 0.061],
      width: h! * 0.3,
      height: h! * 0.22,
    }),
  },
  {
    type: 'ground.shaker',
    name: 'Mesa vibratoria',
    keywords: 'terremoto sismo vibrar temblor seismo mesa edificio',
    category: 'ground',
    params: [
      width(1.2),
      quantity('amplitude', 'Vaivén', 'mm', 20, [1, 150]),
      choice('motion', 'Movimiento', ['De lado a lado', 'Terremoto']),
    ],
    defaultMaterial: 'aluminium',
    shapes: ({ width: w }) => [
      box(w!, w! * 0.035, w! * 0.6, [0, w! * 0.02, 0]),
      ...[-0.4, 0.4].flatMap((x) =>
        [-0.22, 0.22].map((z) =>
          cylinder(w! * 0.0175, w! * 0.08, [w! * x, w! * -0.015, w! * z], ALONG_Z),
        ),
      ),
      box(w! * 0.4, w! * 0.07, w! * 0.012, [0, w! * 0.002, w! * 0.306]),
    ],
    runs: true,
    control: { label: 'Frecuencia', unit: 'Hz', default: 1, min: 0, max: 8, step: 0.1 },
    apparatus: ({ width: w, amplitude, motion }) => ({
      kind: 'shaker',
      amplitude: amplitude! / 1000,
      quake: motion === 1,
      width: w!,
    }),
    panel: ({ width: w }) => ({
      position: [0, w! * 0.002, w! * 0.3126],
      width: w! * 0.38,
      height: w! * 0.062,
    }),
  },
  {
    type: 'ground.tower',
    name: 'Edificio de prueba',
    keywords: 'edificio torre rascacielos terremoto resonancia contrapeso pisos',
    category: 'ground',
    params: [
      height(0.6),
      quantity('floors', 'Pisos', '', 10, [2, 40]),
      choice('frame', 'Hecho de', names(FRAMES)),
      choice('damper', 'Contrapeso arriba', ['No', 'Sí']),
    ],
    defaultMaterial: 'concrete',
    mount: 'weld',
    // Lo que se balancea se dibuja aparte: solo su losa choca con las cosas.
    shapes: ({ height: h }) => [
      box(h! * 0.36, h! * 0.08, h! * 0.36, [0, h! * -0.46, 0]),
      box(h! * 0.34, h! * 0.075, h! * 0.01, [0, h! * -0.46, h! * 0.183]),
    ],
    apparatus: ({ height: h, floors, frame, damper }) => ({
      kind: 'tower',
      floors: Math.round(floors!),
      frame: frame!,
      damper: damper === 1,
      height: h!,
    }),
    panel: ({ height: h }) => ({
      position: [0, h! * -0.46, h! * 0.189],
      width: h! * 0.32,
      height: h! * 0.068,
    }),
  },
  {
    type: 'ground.seismograph',
    name: 'Sismógrafo',
    keywords: 'sismografo terremoto registro medir temblor papel',
    category: 'ground',
    params: [width(0.3)],
    defaultMaterial: 'wood',
    mount: 'weld',
    shapes: ({ width: w }) => [
      box(w!, w! * 0.1, w! * 0.4, [0, w! * -0.3, 0]),
      box(w!, w! * 0.6, w! * 0.05, [0, w! * 0.02, w! * -0.1]),
    ],
    apparatus: () => ({ kind: 'seismograph' }),
    panel: ({ width: w }) => ({
      position: [0, w! * 0.03, w! * -0.0725],
      width: w! * 0.94,
      height: w! * 0.54,
    }),
  },
];
