import { createId } from '@/core/id';
import { add, rotate, ZERO, type Vec3 } from '@/core/math';
import { quantity } from './params';
import type { EntityId, EntityRecord, ParamSpec, PartCategory, PartParams } from './types';

export type ConnectionId = string;
export type CableKind = 'wire' | 'cord';
/** Uniones que van de un punto concreto de una pieza a otro de otra. */
export type LineKind = CableKind | 'pipe' | 'hose';
export type ConnectionKind =
  'weld' | 'hinge' | 'slider' | 'ball' | 'spring' | 'belt' | 'rope' | LineKind;

export const isLineKind = (kind: ConnectionKind): kind is LineKind =>
  kind === 'wire' || kind === 'cord' || kind === 'pipe' || kind === 'hose';

/**
 * Unión entre dos piezas. Datos puros, como las piezas.
 *
 * El punto y el eje se guardan respecto a `a`: al mover una pieza en el editor la unión sigue
 * siendo coherente, porque la otra parte se calcula al empezar la simulación.
 */
export interface ConnectionRecord {
  readonly id: ConnectionId;
  readonly kind: ConnectionKind;
  /** Pieza que se mueve. */
  readonly a: EntityId;
  /** Pieza que la sujeta; null si es el escenario. */
  readonly b: EntityId | null;
  readonly anchorA: Vec3;
  /** Solo lo usa el muelle. En el sistema de `b`, o del mundo si es el escenario. */
  readonly anchorB: Vec3;
  /** Unitario. Bisagra: eje de giro. Corredera: dirección. */
  readonly axis: Vec3;
  readonly params: PartParams;
  /** Solo cables y tuberías: borne o boca de `a` y de `b`. */
  readonly terminals?: readonly [string, string];
  /** Solo cuerdas: poleas por las que pasa, en orden de `a` a `b`. */
  readonly route?: readonly EntityId[];
}

/** Todas las piezas que intervienen en una unión. */
export const linkedPieces = ({ a, b, route }: ConnectionRecord): EntityId[] => [
  a,
  ...(b === null ? [] : [b]),
  ...(route ?? []),
];

export interface ConnectionDefinition {
  readonly kind: ConnectionKind;
  readonly name: string;
  readonly description: string;
  /** Apartado de la biblioteca en el que se ofrece. */
  readonly category: PartCategory;
  readonly params: readonly ParamSpec[];
}

const section = quantity('section', 'Sección', 'mm²', 4, [0.05, 500]);

export const connectionKinds: readonly ConnectionDefinition[] = [
  {
    kind: 'weld',
    category: 'construction',
    name: 'Soldadura',
    description: 'Las dos piezas se mueven como una sola.',
    params: [],
  },
  {
    kind: 'hinge',
    category: 'mechanics',
    name: 'Bisagra',
    description:
      'Gira alrededor de un eje que sale de la cara pulsada. Con topes, solo entre dos ángulos.',
    params: [
      quantity('from', 'Tope, hacia atrás', '°', -180, [-180, 0]),
      quantity('to', 'Tope, hacia delante', '°', 180, [0, 180]),
    ],
  },
  {
    kind: 'slider',
    category: 'mechanics',
    name: 'Corredera',
    description: 'Se desliza en la dirección de la cara pulsada.',
    params: [quantity('travel', 'Recorrido', 'm', 0.5, [0.01, 20])],
  },
  {
    kind: 'ball',
    category: 'mechanics',
    name: 'Rótula',
    description: 'Gira en cualquier dirección alrededor del punto pulsado.',
    params: [],
  },
  {
    kind: 'spring',
    category: 'mechanics',
    name: 'Muelle',
    description: 'Une los dos puntos pulsados con un muelle.',
    params: [
      quantity('stiffness', 'Rigidez', 'N/m', 5000, [1, 1e6]),
      quantity('damping', 'Amortiguación', 'N·s/m', 200, [0, 1e5]),
    ],
  },
  {
    kind: 'belt',
    category: 'mechanics',
    name: 'Correa',
    description: 'Transmite el giro entre dos poleas.',
    params: [],
  },
  {
    kind: 'rope',
    category: 'mechanics',
    name: 'Cuerda',
    description: 'Cuelga una pieza de otra. Puede pasar por poleas y enrollarse en un tambor.',
    params: [
      quantity('diameter', 'Grosor', 'mm', 12, [1, 100]),
      quantity('strength', 'Carga de rotura', 'N', 20_000, [10, 1e7]),
    ],
  },
  {
    kind: 'wire',
    category: 'electricity',
    name: 'Cable',
    description: 'Une un borne con otro.',
    params: [section],
  },
  {
    kind: 'cord',
    category: 'electricity',
    name: 'Cable de enchufe',
    description: 'Une de una vez los dos bornes de cada pieza.',
    params: [section],
  },
  {
    kind: 'hose',
    category: 'motors',
    name: 'Manguera de gasolina',
    description: 'Lleva la gasolina de un bidón a un motor.',
    params: [],
  },
  {
    kind: 'pipe',
    category: 'fluids',
    name: 'Tubería',
    description: 'Lleva agua de una boca a otra.',
    params: [quantity('diameter', 'Diámetro', 'mm', 60, [1, 1000])],
  },
];

export function getConnectionKind(kind: string): ConnectionDefinition {
  const definition = connectionKinds.find((candidate) => candidate.kind === kind);
  if (!definition) throw new Error(`Unión desconocida: "${kind}"`);
  return definition;
}

export function createConnection(
  kind: ConnectionKind,
  a: EntityId,
  b: EntityId | null,
  options: Partial<
    Pick<ConnectionRecord, 'anchorA' | 'anchorB' | 'axis' | 'terminals' | 'route'>
  > = {},
): ConnectionRecord {
  const { params } = getConnectionKind(kind);
  return {
    id: createId(),
    kind,
    a,
    b,
    anchorA: ZERO,
    anchorB: ZERO,
    axis: [0, 1, 0],
    params: Object.fromEntries(params.map((spec) => [spec.key, spec.default])),
    ...options,
  };
}

/** Punto y eje de la unión en el mundo, con las piezas donde se construyeron. */
export function connectionFrame(
  { anchorA, axis }: ConnectionRecord,
  { transform }: EntityRecord,
): { anchor: Vec3; axis: Vec3 } {
  return {
    anchor: add(transform.position, rotate(transform.rotation, anchorA)),
    axis: rotate(transform.rotation, axis),
  };
}

/** Las fichas y los iconos de las uniones comparten nombres con los de los componentes. */
export const linkKey = (kind: ConnectionKind) => `link.${kind}`;
