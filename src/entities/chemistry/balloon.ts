import type { Vec3 } from '@/core/math';
import { cylinder, placed } from '../building';
import { choice, length } from '../params';
import type { BalloonModel, GasKind, PartDefinition, PartParams } from '../types';

/** El orden se guarda en las partidas: lo nuevo va al final. */
const GASES: readonly { readonly name: string; readonly gas: GasKind | null }[] = [
  { name: 'Helio', gas: 'helium' },
  { name: 'Deshinchado', gas: null },
  { name: 'Hidrógeno', gas: 'hydrogen' },
  { name: 'Aire', gas: 'air' },
  { name: 'CO₂', gas: 'carbonic' },
];
const COLORS: readonly { readonly name: string; readonly color: Vec3 }[] = [
  { name: 'Rojo', color: [0.9, 0.1, 0.1] },
  { name: 'Azul', color: [0.1, 0.25, 0.95] },
  { name: 'Verde', color: [0.1, 0.8, 0.2] },
  { name: 'Amarillo', color: [0.98, 0.85, 0.1] },
  { name: 'Blanco', color: [0.97, 0.97, 0.97] },
  { name: 'Negro', color: [0.03, 0.03, 0.03] },
];

/** kg por m² de goma: uno corriente, de 28 cm, pesa 3 g. */
const SKIN = 0.0125;
/** Lo que mide deshinchado, y lo que mide su cuello, en partes del radio que tiene lleno. */
export const LIMP = 0.3;
export const NECK = 0.2;

const isEmpty = ({ gas }: PartParams) => GASES[gas!]!.gas === null;

/** Altura de la boca: por ahí se ata, o se pone en un recipiente. */
const mouthOf = (params: PartParams) => params.radius! * -((isEmpty(params) ? LIMP : 1) + NECK);

function model(params: PartParams): BalloonModel {
  return {
    radius: params.radius!,
    mouth: mouthOf(params),
    gas: GASES[params.gas!]!.gas,
    color: COLORS[params.color!]!.color,
  };
}

export const balloon: PartDefinition = {
  type: 'chemistry.balloon',
  name: 'Globo',
  keywords: 'helio hidrogeno aire gas flotar hinchar volar fiesta goma',
  category: 'chemistry',
  params: [
    length('radius', 'Radio lleno', 0.14, [0, 1, 2], true),
    choice(
      'gas',
      'Lleno de',
      GASES.map(({ name }) => name),
    ),
    choice(
      'color',
      'Color',
      COLORS.map(({ name }) => name),
    ),
  ],
  defaultMaterial: 'latex',
  shapes: (params) => {
    const r = params.radius!;
    const body = isEmpty(params) ? r * LIMP : r;
    return [
      placed({ kind: 'sphere', radius: body }, [0, 0, 0]),
      // Entra un poco en la bola, para que no quede un hueco.
      cylinder(r * 0.07, r * NECK * 1.05, [0, -body - r * NECK * 0.475, 0]),
    ];
  },
  mass: ({ radius }) => 4 * Math.PI * radius! ** 2 * SKIN,
  mount: 'weld',
  balloon: model,
};
