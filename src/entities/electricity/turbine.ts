import { compose, IDENTITY, quatFromEuler, type Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { ALONG_Z, box, cylinder, forwards, placed, polarity } from '../building';
import { length, quantity } from '../params';
import type { PartDefinition, PartParams, TurbineModel } from '../types';

/** Medidas de la caja de conexiones, al pie del poste. */
const BOX = { width: 0.26, height: 0.3, depth: 0.14 } as const;
/** Todo a escala de las palas y del poste, hasta un tamaño: los mayores no necesitan más. */
const headScale = (radius: number) => Math.min(1.6, radius / 1.2);
const footScale = (tall: number) => Math.min(1.6, tall / 4);
const thicknessOf = (tall: number) => Math.min(0.12, tall * 0.016);
/** m del poste al centro de las palas. */
const AHEAD = 0.42;

/** Lo que se vuelve hacia el viento, respecto a lo alto del poste: la góndola y su veleta. */
const headShapes = (radius: number): PlacedShape[] => {
  const s = headScale(radius);
  return [
    cylinder(0.12 * s, 0.62 * s, [0, 0, 0.02], ALONG_Z),
    cylinder(0.022 * s, 0.9 * s, [0, 0, -0.7 * s], ALONG_Z),
    box(0.014 * s, 0.42 * s, 0.42 * s, [0, 0.02 * s, -1.22 * s]),
  ];
};

/** Las palas y su buje, alrededor de su eje, que es Z. */
const bladeShapes = (radius: number): PlacedShape[] => {
  const hub = 0.13 * headScale(radius);
  const reach = radius - hub * 0.6;
  const chord = radius * 0.13;
  return [
    cylinder(hub, hub * 1.1, [0, 0, 0], ALONG_Z),
    placed({ kind: 'cone', radius: hub, height: hub * 1.3 }, [0, 0, hub * 1.2], ALONG_Z),
    ...Array.from({ length: 3 }, (_, i): PlacedShape => {
      const turned = {
        position: [0, 0, 0] as Vec3,
        rotation: quatFromEuler(0, 0, (i * 2 * Math.PI) / 3),
      };
      // Dos tramos: el de la punta, más estrecho y menos torcido.
      const at = {
        position: [0, hub * 0.6 + reach / 2, 0] as Vec3,
        rotation: quatFromEuler(0, 0.35, 0),
      };
      return {
        shape: { kind: 'box', width: chord, height: reach, depth: chord * 0.14 },
        ...compose(turned, at),
      };
    }),
  ];
};

const modelOf = ({ radius, height: h, power }: PartParams): TurbineModel => ({
  radius: radius!,
  power: power!,
  hub: [0, h! / 2, 0],
  head: headShapes(radius!),
  blades: bladeShapes(radius!).map((shape) => ({
    ...shape,
    position: [
      shape.position[0],
      shape.position[1],
      shape.position[2] + AHEAD * headScale(radius!),
    ] as Vec3,
  })),
});

export const turbine: PartDefinition = {
  type: 'electric.turbine',
  name: 'Aerogenerador',
  keywords: 'viento molino eolica energia renovable generador turbina aspas palas',
  category: 'electricity',
  params: [
    length('radius', 'Largo de las palas', 1.2, [0], true),
    length('height', 'Altura del poste', 4, [1]),
    quantity('voltage', 'Tensión en vacío', 'V', 15, [0.1, 1000]),
    quantity('power', 'Potencia máxima', 'W', 1000, [1, 1_000_000]),
  ],
  defaultMaterial: 'plastic-white',
  shapes: (params) => {
    const { hub, head, blades } = modelOf(params);
    const h = params.height!;
    const thick = thicknessOf(h);
    const s = footScale(h);
    return [
      cylinder(thick, h, [0, 0, 0]),
      cylinder(0.3 * s, 0.06 * s, [0, h / -2 + 0.03 * s, 0]),
      box(BOX.width * s, BOX.height * s, BOX.depth * s, [0, h / -2 + 0.4 * s, thick + 0.05 * s]),
      ...[...head, ...blades].map((shape): PlacedShape => ({
        ...shape,
        position: [shape.position[0], shape.position[1] + hub[1], shape.position[2]],
        rotation: shape.rotation ?? IDENTITY,
        wheel: true,
      })),
    ];
  },
  mass: ({ radius, height: h }) => 12 * h! + 16 * radius! ** 2,
  mount: 'weld',
  turbine: modelOf,
  electrical: ({ height: h, voltage, power }) => {
    const s = footScale(h!);
    const thick = thicknessOf(h!);
    const [y, z] = [h! / -2 + 0.4 * s, thick + (0.05 + BOX.depth / 2) * s];
    return {
      ports: [forwards(polarity([0.07 * s, y, z], [-0.07 * s, y, z], 0.03 * s))],
      model: { kind: 'turbine', voltage: voltage!, power: power! },
    };
  },
};
