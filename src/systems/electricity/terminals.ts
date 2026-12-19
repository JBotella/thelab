import { add, compose, IDENTITY, scale, type Transform, type Vec3 } from '@/core/math';
import type { ConnectionRecord } from '@/entities/connections';
import { getPart } from '@/entities/registry';
import type { EntityRecord, Port, Terminal, WorldDocument } from '@/entities/types';

export const isCable = ({ kind }: ConnectionRecord) => kind === 'wire' || kind === 'cord';

export const portsOf = ({ type, params }: EntityRecord): readonly Port[] =>
  getPart(type).electrical?.(params).ports ?? [];

/** Varias parejas pueden compartir un borne. */
export const terminalsOf = (entity: EntityRecord): Terminal[] => [
  ...new Map(
    portsOf(entity)
      .flat()
      .map((terminal) => [terminal.id, terminal]),
  ).values(),
];

export const findTerminal = (entity: EntityRecord, id: string): Terminal | undefined =>
  terminalsOf(entity).find((terminal) => terminal.id === id);

/** Pareja de bornes a la que pertenece uno: la que une de una vez un cable de enchufe. */
export const portOf = (entity: EntityRecord, terminal: string): Port | undefined =>
  portsOf(entity).find((port) => port.some(({ id }) => id === terminal));

/** Extremo de un cable: en el borne, o entre los dos si es de enchufe. Respecto a la pieza. */
export function cableEnd(
  { kind }: ConnectionRecord,
  entity: EntityRecord,
  terminal: string,
): { point: Vec3; size: number } | null {
  const port = portOf(entity, terminal);
  if (!port) return null;
  const [first, second] = port;
  if (kind === 'cord') {
    return { point: scale(add(first.position, second.position), 0.5), size: first.size };
  }
  const { position, size } = first.id === terminal ? first : second;
  return { point: position, size };
}

export const toWorld = (transform: Transform, position: Vec3): Vec3 =>
  compose(transform, { position, rotation: IDENTITY }).position;

/** Posición del mando de una pieza: la que eligió el jugador o la de serie. */
export const controlOf = (
  { controls }: Pick<WorldDocument, 'controls'>,
  { id, type }: EntityRecord,
): number => controls[id] ?? getPart(type).control?.default ?? 0;
