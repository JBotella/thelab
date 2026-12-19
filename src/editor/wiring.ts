import { distance, dot, invert, rotate, scale, subtract, type Vec3 } from '@/core/math';
import {
  createConnection,
  type CableKind,
  type ConnectionKind,
  type ConnectionRecord,
} from '@/entities/connections';
import type { EntityRecord, Terminal, WorldDocument } from '@/entities/types';
import { isCable, terminalsOf, toWorld } from '@/systems/electricity/terminals';
import type { LinkPoint } from './linking';
import type { Sight } from './mounting';
import type { SurfaceHit } from './placement';

/** Radianes entre el cursor y un borne para que lo atraiga: unos 35 píxeles. */
const MAGNET_ANGLE = 0.045;
/** Un borne algo más lejos que lo señalado sigue a la vista; más allá, está tapado. */
const MAGNET_DEPTH = 0.1;

export const isCableKind = (kind: ConnectionKind): kind is CableKind =>
  kind === 'wire' || kind === 'cord';

/**
 * Borne que señala el jugador. Son pequeños: basta con apuntar cerca, o a cualquier parte de la
 * pieza, que ofrece su borne más próximo.
 */
export function aimAtTerminal(
  hit: SurfaceHit | null,
  { origin, direction }: Sight,
  entities: readonly EntityRecord[],
): { entity: EntityRecord; terminal: Terminal } | null {
  const limit = hit ? distance(origin, hit.point) + MAGNET_DEPTH : Infinity;
  let best: { entity: EntityRecord; terminal: Terminal } | null = null;
  let nearest = Infinity;
  for (const entity of entities) {
    const pointed = entity.id === hit?.target?.id;
    for (const terminal of terminalsOf(entity)) {
      const offset = subtract(toWorld(entity.transform, terminal.position), origin);
      const depth = dot(offset, direction);
      if (depth <= 0 || (!pointed && depth > limit)) continue;
      const angle = Math.hypot(...subtract(offset, scale(direction, depth))) / depth;
      if (angle >= nearest || (!pointed && angle > MAGNET_ANGLE)) continue;
      nearest = angle;
      best = { entity, terminal };
    }
  }
  return best;
}

export const toTerminalPoint = (
  { id, transform }: EntityRecord,
  terminal: Terminal,
  normal: Vec3,
): LinkPoint => ({
  entity: id,
  point: terminal.position,
  normal: rotate(invert(transform.rotation), normal),
  terminal: terminal.id,
});

/** Tiende un cable entre dos bornes, o explica por qué no se puede. */
export function connectTerminals(
  kind: CableKind,
  first: LinkPoint,
  second: LinkPoint,
  { connections }: Pick<WorldDocument, 'connections'>,
): { connection: ConnectionRecord } | { error: string } {
  const [a, b] = [first.entity, second.entity];
  const [from, to] = [first.terminal, second.terminal];
  if (a === null || b === null || !from || !to) return { error: 'Un cable va de borne a borne.' };
  if (a === b) return { error: 'Elige los bornes de dos piezas distintas.' };
  const repeated = Object.values(connections).some((link) => {
    if (!isCable(link) || link.kind !== kind || !link.terminals) return false;
    const [start, end] = link.terminals;
    return (
      (link.a === a && link.b === b && start === from && end === to) ||
      (link.a === b && link.b === a && start === to && end === from)
    );
  });
  if (repeated) return { error: 'Esos dos bornes ya están unidos.' };
  return {
    connection: createConnection(kind, a, b, {
      anchorA: first.point,
      anchorB: second.point,
      terminals: [from, to],
    }),
  };
}
