import { getPart } from './registry';
import type { EntityRecord, PartCategory } from './types';

/** Tamaño de una máquina en una mesa, respecto al normal: es una maqueta. */
export const MODEL_SCALE = 0.2;

/**
 * Lo que se usa sobre una mesa sale en ella de su tamaño de verdad. Las piezas que van juntas
 * comparten escala, para que la bureta siga llegando al vaso y el láser, a la altura de la lente.
 */
const BY_CATEGORY: Partial<Record<PartCategory, number>> = {
  chemistry: 0.45,
  optics: 0.4,
  fluids: 0.4,
  astronomy: 1,
  // Los instrumentos ya miden lo que los de verdad.
  measure: 1,
  magnetism: 1,
  gases: 1,
  ballistics: 1,
  quantum: 1,
  biology: 1,
  ground: 1,
  separation: 1,
  waves: 1,
};
const BY_TYPE: Readonly<Record<string, number>> = {
  // Estas ya miden lo que las de verdad.
  'chemistry.furnace': 1,
  'chemistry.torch': 1,
  'chemistry.extinguisher': 1,
  'chemistry.crucible': 1,
  'chemistry.mould': 1,
  'chemistry.sketch-mould': 1,
  'chemistry.balloon': 1,
  'optics.thermometer': 0.7,
  'electronic.oscilloscope': 0.5,
  'electric.supply': 0.5,
  'electric.outlet': 0.4,
  'electric.solar': 0.4,
  'electric.battery': 0.3,
  'electric.transformer': 0.3,
};

const scaleOf = ({ type }: Pick<EntityRecord, 'type'>) =>
  BY_TYPE[type] ?? BY_CATEGORY[getPart(type).category] ?? MODEL_SCALE;

/** Escala en una mesa de unas piezas que se colocan a la vez: la de la que más se reduce. */
export const benchScaleOf = (pieces: readonly Pick<EntityRecord, 'type'>[]): number =>
  pieces.length === 0 ? MODEL_SCALE : Math.min(...pieces.map(scaleOf));
