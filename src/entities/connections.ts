import { createId } from '@/core/id';
import { add, rotate, ZERO, type Vec3 } from '@/core/math';
import type { EntityId, EntityRecord, ParamSpec, PartParams } from './types';

export type ConnectionId = string;
export type ConnectionKind = 'weld' | 'hinge' | 'slider' | 'ball' | 'spring' | 'belt';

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
}

export interface ConnectionDefinition {
  readonly kind: ConnectionKind;
  readonly name: string;
  readonly description: string;
  readonly params: readonly ParamSpec[];
}

const param = (
  key: string,
  label: string,
  unit: string,
  value: number,
  [min, max]: readonly [number, number],
): ParamSpec => ({ key, label, unit, default: value, min, max, axes: [], isRadius: false });

export const connectionKinds: readonly ConnectionDefinition[] = [
  {
    kind: 'weld',
    name: 'Soldadura',
    description: 'Las dos piezas se mueven como una sola.',
    params: [],
  },
  {
    kind: 'hinge',
    name: 'Bisagra',
    description: 'Gira alrededor de un eje que sale de la cara pulsada.',
    params: [],
  },
  {
    kind: 'slider',
    name: 'Corredera',
    description: 'Se desliza en la dirección de la cara pulsada.',
    params: [param('travel', 'Recorrido', 'm', 0.5, [0.01, 20])],
  },
  {
    kind: 'ball',
    name: 'Rótula',
    description: 'Gira en cualquier dirección alrededor del punto pulsado.',
    params: [],
  },
  {
    kind: 'spring',
    name: 'Muelle',
    description: 'Une los dos puntos pulsados con un muelle.',
    params: [
      param('stiffness', 'Rigidez', 'N/m', 5000, [1, 1e6]),
      param('damping', 'Amortiguación', 'N·s/m', 200, [0, 1e5]),
    ],
  },
  {
    kind: 'belt',
    name: 'Correa',
    description: 'Transmite el giro entre dos poleas.',
    params: [],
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
  options: Partial<Pick<ConnectionRecord, 'anchorA' | 'anchorB' | 'axis'>> = {},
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
