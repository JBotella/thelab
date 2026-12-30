import { compose, IDENTITY, quatAround, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { ALONG_X, ALONG_Z, box, cylinder, height, placed } from '../building';
import type { ApparatusModel } from '../apparatus';
import type { PartDefinition } from '../types';

/** Las medidas son partes de su altura. */
const ARM = 0.13;
const PANEL = { width: 0.3, height: 0.2, depth: 0.04, up: 0 } as const;

const cupsOf = (h: number): PlacedShape[] => [
  cylinder(h * 0.022, h * 0.05, [0, 0, 0]),
  ...[0, 1, 2].flatMap((i) => {
    const turned = {
      position: [0, 0, 0] as Vec3,
      rotation: quatAround([0, 1, 0], (i * 2 * Math.PI) / 3),
    };
    return [
      cylinder(h * 0.006, h * ARM, [(h * ARM) / 2, 0, 0], ALONG_X),
      placed({ kind: 'cone', radius: h * 0.035, height: h * 0.06 }, [h * ARM, 0, 0], ALONG_Z),
    ].map(({ shape, position, rotation }): PlacedShape => ({
      shape,
      ...compose(turned, { position, rotation: rotation ?? IDENTITY }),
    }));
  }),
];

/** Mira hacia +Z: la cola queda al otro lado. */
const vaneOf = (h: number): PlacedShape[] => [
  cylinder(h * 0.02, h * 0.03, [0, h * -0.12, 0]),
  cylinder(h * 0.007, h * 0.3, [0, h * -0.12, h * -0.01], ALONG_Z),
  placed({ kind: 'cone', radius: h * 0.02, height: h * 0.05 }, [0, h * -0.12, h * 0.16], ALONG_Z),
  box(h * 0.008, h * 0.09, h * 0.1, [0, h * -0.12, h * -0.2]),
];

const modelOf = (h: number): Extract<ApparatusModel, { kind: 'anemometer' }> => ({
  kind: 'anemometer',
  hub: [0, h * 0.47, 0],
  arm: h * ARM,
  cups: cupsOf(h),
  vane: vaneOf(h),
});

export const anemometer: PartDefinition = {
  type: 'measure.anemometer',
  name: 'Anemómetro',
  keywords: 'viento veleta velocidad direccion racha cazoletas medir meteorologia',
  category: 'measure',
  params: [height(1.4)],
  defaultMaterial: 'plastic-white',
  mount: 'weld',
  shapes: ({ height: h }) => {
    const { hub, cups, vane } = modelOf(h!);
    return [
      cylinder(h! * 0.014, h! * 0.94, [0, h! * -0.03, 0]),
      cylinder(h! * 0.13, h! * 0.03, [0, h! * -0.485, 0]),
      box(h! * PANEL.width, h! * PANEL.height, h! * PANEL.depth, [0, h! * PANEL.up, h! * 0.03]),
      ...[...cups, ...vane].map((shape): PlacedShape => ({
        ...shape,
        position: [shape.position[0], shape.position[1] + hub[1], shape.position[2]],
        wheel: true,
      })),
    ];
  },
  apparatus: ({ height: h }) => modelOf(h!),
  panel: ({ height: h }) => ({
    position: [0, h! * PANEL.up, h! * (0.03 + PANEL.depth / 2) + 0.001],
    width: h! * PANEL.width * 0.92,
    height: h! * PANEL.height * 0.9,
  }),
};
