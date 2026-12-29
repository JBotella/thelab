import { quatFromEuler } from '@/core/math';
import { ALONG_X, box, cylinder, height, openVessel, placed, polarity } from '../building';
import { choice, quantity } from '../params';
import type { Control, PartDefinition, PartParams } from '../types';
import { ELECTROLYTES, INKS, METAL_CELLS, SALTS } from './data';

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

/** El borne positivo queda en la placa que tira de los electrones. */
function cellPorts({ height: h, left, right }: PartParams) {
  const at = (side: number) => [side * h! * 0.22, h! * 0.52, 0] as const;
  const isRight = METAL_CELLS[right!]!.potential >= METAL_CELLS[left!]!.potential;
  return [polarity(at(isRight ? 1 : -1), at(isRight ? -1 : 1), h! * 0.045)];
}

export const separation: readonly PartDefinition[] = [
  {
    type: 'separation.electrolysis',
    name: 'Cuba de electrólisis',
    keywords: 'electrolisis hidrogeno oxigeno agua corriente cobre faraday hofmann',
    category: 'separation',
    params: [height(0.4), choice('liquid', 'Líquido', ['Agua con sosa', 'Sulfato de cobre'])],
    defaultMaterial: 'glass',
    shapes: ({ height: h }) => [
      box(h! * 0.9, h! * 0.05, h! * 0.36, [0, h! * -0.475, 0]),
      ...[-1, 1].map((side) => cylinder(h! * 0.075, h! * 0.82, [side * h! * 0.22, h! * 0.02, 0])),
      cylinder(h! * 0.04, h! * 0.44, [0, h! * -0.32, 0], ALONG_X),
      box(h! * 0.62, h! * 0.15, h! * 0.02, [0, h! * -0.375, h! * 0.17]),
    ],
    electrical: ({ height: h }) => ({
      ports: [
        polarity([h! * 0.4, h! * -0.42, h! * 0.08], [h! * -0.4, h! * -0.42, h! * 0.08], h! * 0.04),
      ],
      model: { kind: 'diode', forward: 1.8, rating: 20, resistance: 8 },
    }),
    control: pace(20, 1),
    apparatus: ({ height: h, liquid }) => ({
      kind: 'electrolysis',
      liquid: liquid ? 'copper' : 'water',
      tube: Math.PI * (h! * 6.4) ** 2 * h! * 70,
    }),
    panel: ({ height: h }) => ({
      position: [0, h! * -0.375, h! * 0.181],
      width: h! * 0.6,
      height: h! * 0.135,
    }),
  },
  {
    type: 'separation.cell',
    name: 'Pila hecha por ti',
    keywords: 'pila limon volta daniell cinc cobre placas metal tension',
    category: 'separation',
    params: [
      height(0.2),
      { ...choice('left', 'Placa izquierda', names(METAL_CELLS)), default: 2 },
      { ...choice('right', 'Placa derecha', names(METAL_CELLS)), default: 5 },
      choice('between', 'Entre las dos', names(ELECTROLYTES)),
    ],
    defaultMaterial: 'glass',
    shapes: ({ height: h }) => [
      ...openVessel(h! * 0.4, h! * 0.8, h! * 0.02).map((piece) => ({
        ...piece,
        position: [0, piece.position[1] - h! * 0.1, 0] as const,
      })),
      box(h! * 0.62, h! * 0.2, h! * 0.02, [0, h! * -0.36, h! * 0.41]),
    ],
    electrical: (params) => {
      const [left, right] = [METAL_CELLS[params.left!]!, METAL_CELLS[params.right!]!];
      return {
        ports: cellPorts(params),
        model: {
          kind: 'battery',
          voltage: Math.abs(left.potential - right.potential),
          capacity: 4,
          resistance: ELECTROLYTES[params.between!]!.resistance,
          charge: 1,
        },
      };
    },
    apparatus: ({ height: h, left, right }) => ({
      kind: 'cell',
      left: left!,
      right: right!,
      height: h!,
    }),
    panel: ({ height: h }) => ({
      position: [0, h! * -0.36, h! * 0.421],
      width: h! * 0.6,
      height: h! * 0.18,
    }),
  },
  {
    type: 'separation.still',
    name: 'Destilador',
    keywords: 'destilar alcohol alambique vino etanol refrigerante hervir',
    category: 'separation',
    params: [
      height(0.5),
      quantity('millilitres', 'Mezcla', 'mL', 250, [50, 5000]),
      quantity('strength', 'Alcohol', '%', 12, [0, 95]),
      quantity('power', 'Calentador', 'W', 500, [50, 20_000]),
    ],
    defaultMaterial: 'glass',
    shapes: ({ height: h }) => [
      box(h! * 0.36, h! * 0.1, h! * 0.36, [h! * -0.5, h! * -0.45, 0]),
      placed({ kind: 'sphere', radius: h! * 0.19 }, [h! * -0.5, h! * -0.22, 0]),
      cylinder(h! * 0.05, h! * 0.42, [h! * -0.5, h! * 0.13, 0]),
      cylinder(h! * 0.018, h! * 0.2, [h! * -0.5, h! * 0.4, 0]),
      // El refrigerante baja hacia el vaso que recoge.
      placed(
        { kind: 'cylinder', radius: h! * 0.045, height: h! },
        [h! * -0.035, h! * 0.065, 0],
        quatFromEuler(0, 0, 1.02),
      ),
      cylinder(h! * 0.13, h! * 0.24, [h! * 0.42, h! * -0.38, 0]),
      box(h! * 0.42, h! * 0.3, h! * 0.02, [h! * -0.02, h! * -0.33, h! * 0.12]),
    ],
    runs: true,
    control: pace(20, 1),
    apparatus: ({ height: h, millilitres, strength, power }) => ({
      kind: 'still',
      millilitres: millilitres!,
      strength: strength! / 100,
      power: power!,
      height: h!,
    }),
    panel: ({ height: h }) => ({
      position: [h! * -0.02, h! * -0.33, h! * 0.131],
      width: h! * 0.4,
      height: h! * 0.28,
    }),
  },
  {
    type: 'separation.crystals',
    name: 'Vaso de cristales',
    keywords: 'cristal cristalizar sal alumbre sulfato cobre saturada',
    category: 'separation',
    params: [
      height(0.24),
      choice('salt', 'Disuelto', names(SALTS)),
      choice('way', 'Cómo', ['Se enfría despacio', 'Se enfría deprisa', 'Se evapora']),
    ],
    defaultMaterial: 'glass',
    shapes: ({ height: h }) => [
      ...openVessel(h! * 0.45, h! * 0.7, h! * 0.02).map((piece) => ({
        ...piece,
        position: [0, piece.position[1] + h! * 0.15, 0] as const,
      })),
      box(h! * 0.95, h! * 0.28, h! * 0.95, [0, h! * -0.36, 0]),
    ],
    runs: true,
    control: pace(14_400, 600),
    apparatus: ({ height: h, salt, way }) => ({
      kind: 'crystals',
      salt: salt!,
      way: (['slow', 'fast', 'dry'] as const)[way!]!,
      height: h!,
    }),
    panel: ({ height: h }) => ({
      position: [0, h! * -0.36, h! * 0.481],
      width: h! * 0.9,
      height: h! * 0.26,
    }),
  },
  {
    type: 'separation.paper',
    name: 'Cromatografía en papel',
    keywords: 'cromatografia tinta rotulador colores papel separar pigmentos',
    category: 'separation',
    params: [height(0.3), choice('ink', 'Tinta', names(INKS))],
    defaultMaterial: 'glass',
    shapes: ({ height: h }) => [
      ...openVessel(h! * 0.24, h! * 0.3, h! * 0.012).map((piece) => ({
        ...piece,
        position: [0, piece.position[1] - h! * 0.35, 0] as const,
      })),
      box(h! * 0.02, h! * 0.98, h! * 0.02, [h! * -0.3, h! * -0.01, 0]),
      box(h! * 0.34, h! * 0.02, h! * 0.02, [h! * -0.14, h! * 0.47, 0]),
      box(h! * 0.56, h! * 0.14, h! * 0.02, [0, h! * -0.43, h! * 0.26]),
    ],
    runs: true,
    control: pace(60, 5),
    apparatus: ({ height: h, ink }) => ({
      kind: 'paper',
      ink: ink!,
      length: h! * 0.66,
      height: h!,
    }),
    panel: ({ height: h }) => ({
      position: [0, h! * -0.43, h! * 0.271],
      width: h! * 0.54,
      height: h! * 0.125,
    }),
  },
];
