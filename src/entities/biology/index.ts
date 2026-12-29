import { ALONG_X, box, cylinder, height, openVessel, placed } from '../building';
import { choice, length, quantity } from '../params';
import type { Control, PartDefinition } from '../types';
import { SAMPLES, SPECIES } from './data';

const names = (list: readonly { readonly name: string }[]) => list.map(({ name }) => name);
/** Lo lento va a ritmo real con esto a cero, y si no, tantas veces más deprisa. */
const pace = (max: number, step: number): Control => ({
  label: 'Acelerar',
  unit: '×',
  default: 0,
  min: 0,
  max,
  step,
});

export const biology: readonly PartDefinition[] = [
  {
    type: 'biology.microscope',
    name: 'Microscopio',
    keywords: 'microscopio celula aumento objetivo preparacion cebolla sangre bacterias',
    category: 'biology',
    params: [height(0.42), choice('sample', 'Preparación', names(SAMPLES))],
    defaultMaterial: 'plastic-white',
    shapes: ({ height: h }) => [
      box(h! * 0.5, h! * 0.08, h! * 0.6, [h! * -0.4, h! * -0.46, 0]),
      box(h! * 0.14, h! * 0.72, h! * 0.12, [h! * -0.4, h! * -0.08, h! * -0.22]),
      box(h! * 0.36, h! * 0.035, h! * 0.34, [h! * -0.4, h! * -0.17, h! * 0.02]),
      box(h! * 0.16, h! * 0.12, h! * 0.36, [h! * -0.4, h! * 0.25, h! * -0.08]),
      cylinder(h! * 0.05, h! * 0.2, [h! * -0.4, h! * 0.1, h! * 0.03]),
      cylinder(h! * 0.045, h! * 0.2, [h! * -0.4, h! * 0.4, h! * 0.03]),
      ...[-1, 1].map((side) =>
        cylinder(
          h! * 0.055,
          h! * 0.05,
          [h! * (-0.4 + side * 0.1), h! * -0.22, h! * -0.22],
          ALONG_X,
        ),
      ),
      // La pantalla redonda en la que se ve, y su pie.
      box(h! * 0.82, h! * 0.92, h! * 0.04, [h! * 0.42, h! * 0.04, h! * -0.06]),
      box(h! * 0.5, h! * 0.06, h! * 0.3, [h! * 0.42, h! * -0.45, 0]),
    ],
    mass: ({ height: h }) => 60 * h! ** 3 + 1,
    control: { label: 'Objetivo', unit: '', default: 0, min: 0, max: 3, step: 1 },
    apparatus: ({ height: h, sample }) => ({
      kind: 'microscope',
      sample: SAMPLES[sample!]!.id,
      height: h!,
    }),
    panel: ({ height: h }) => ({
      position: [h! * 0.42, h! * -0.355, h! * -0.036],
      width: h! * 0.5,
      height: h! * 0.1,
    }),
  },
  {
    type: 'biology.dish',
    name: 'Placa de cultivo',
    keywords: 'bacterias petri cultivo colonia antibiotico estufa crecer',
    category: 'biology',
    params: [
      length('radius', 'Radio', 0.12, [0, 2], true),
      quantity('celsius', 'Temperatura', '°C', 37, [0, 60]),
      choice('antibiotic', 'Pastilla de antibiótico', ['No', 'Sí']),
    ],
    defaultMaterial: 'glass',
    shapes: ({ radius: r }) => [
      box(r! * 2.3, r! * 0.5, r! * 2.3, [0, r! * -0.25, 0]),
      ...openVessel(r!, r! * 0.22, r! * 0.03).map((piece) => ({
        ...piece,
        position: [0, piece.position[1] + r! * 0.11, 0] as const,
      })),
    ],
    runs: true,
    control: pace(3600, 300),
    apparatus: ({ radius: r, celsius, antibiotic }) => ({
      kind: 'dish',
      radius: r!,
      celsius: celsius!,
      antibiotic: antibiotic === 1,
    }),
    panel: ({ radius: r }) => ({
      position: [0, r! * -0.25, r! * 1.156],
      width: r! * 2.2,
      height: r! * 0.44,
    }),
  },
  {
    type: 'biology.plant',
    name: 'Maceta con semilla',
    keywords: 'planta semilla crecer luz agua judia girasol trigo maceta',
    category: 'biology',
    params: [
      length('radius', 'Radio', 0.09, [0, 1, 2], true),
      choice('species', 'Semilla', names(SPECIES)),
      quantity('light', 'Luz al día', 'h', 12, [0, 24]),
      quantity('water', 'Riego', '%', 50, [0, 100]),
      choice('from', 'La luz viene', ['De arriba', 'De un lado']),
    ],
    defaultMaterial: 'plastic',
    shapes: ({ radius: r }) => [
      ...openVessel(r!, r! * 1.7, r! * 0.08),
      cylinder(r! * 0.9, r! * 1.35, [0, r! * -0.1, 0]),
      box(r! * 1.5, r! * 0.62, r! * 0.08, [0, r! * -0.1, r! * 1.02]),
    ],
    mass: ({ radius: r }) => 2000 * r! ** 3 + 0.1,
    runs: true,
    control: pace(864_000, 43_200),
    apparatus: ({ radius: r, species, light, water, from }) => ({
      kind: 'plant',
      species: species!,
      light: light!,
      water: water! / 100,
      sideways: from === 1,
      radius: r!,
    }),
    panel: ({ radius: r }) => ({
      position: [0, r! * -0.1, r! * 1.066],
      width: r! * 1.44,
      height: r! * 0.56,
    }),
  },
  {
    type: 'biology.waterweed',
    name: 'Elodea con lámpara',
    keywords: 'fotosintesis alga elodea oxigeno burbujas luz planta acuatica',
    category: 'biology',
    params: [height(0.4), quantity('carbon', 'CO₂ en el agua', '%', 100, [0, 100])],
    defaultMaterial: 'glass',
    shapes: ({ height: h }) => [
      ...openVessel(h! * 0.24, h! * 0.72, h! * 0.012).map((piece) => ({
        ...piece,
        position: [0, piece.position[1] + h! * 0.0, 0] as const,
      })),
      box(h! * 0.95, h! * 0.13, h! * 0.52, [h! * 0.16, h! * -0.43, 0]),
      // La lámpara, en su brazo.
      box(h! * 0.04, h! * 0.72, h! * 0.04, [h! * 0.56, h! * -0.02, 0]),
      placed(
        { kind: 'cone', radius: h! * 0.1, height: h! * 0.14 },
        [h! * 0.44, h! * 0.3, 0],
        ALONG_X,
      ),
    ],
    control: { label: 'Lámpara', unit: '%', default: 0, min: 0, max: 100, step: 5 },
    apparatus: ({ height: h, carbon }) => ({
      kind: 'waterweed',
      carbon: carbon! / 100,
      height: h!,
    }),
    panel: ({ height: h }) => ({
      position: [h! * 0.16, h! * -0.43, h! * 0.266],
      width: h! * 0.9,
      height: h! * 0.115,
    }),
  },
];
