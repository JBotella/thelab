import { distance, dot, invert, rotate, scale, subtract, type Vec3 } from '@/core/math';
import { createConnection, type ConnectionRecord, type LineKind } from '@/entities/connections';
import type { EntityRecord, Terminal, WorldDocument } from '@/entities/types';
import { toWorld } from '@/systems/electricity/terminals';
import { endsFor } from '@/systems/network/lines';
import type { LinkPoint } from './linking';
import type { Sight } from './mounting';
import type { SurfaceHit } from './placement';

/** Radianes entre el cursor y un borne para que lo atraiga: unos 35 píxeles. */
const MAGNET_ANGLE = 0.045;
/** Un borne algo más lejos que lo señalado sigue a la vista; más allá, está tapado. */
const MAGNET_DEPTH = 0.1;

/**
 * Borne que señala el jugador. Son pequeños: basta con apuntar cerca, o a cualquier parte de la
 * pieza, que ofrece su borne más próximo.
 */
export function aimAtTerminal(
  hit: SurfaceHit | null,
  { origin, direction }: Sight,
  entities: readonly EntityRecord[],
  kind: LineKind,
): { entity: EntityRecord; terminal: Terminal } | null {
  const limit = hit ? distance(origin, hit.point) + MAGNET_DEPTH : Infinity;
  let best: { entity: EntityRecord; terminal: Terminal } | null = null;
  let nearest = Infinity;
  for (const entity of entities) {
    const pointed = entity.id === hit?.target?.id;
    for (const terminal of endsFor(kind, entity)) {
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

/** Tiende un cable entre dos bornes, o una tubería entre dos bocas, o explica por qué no se puede. */
export function connectTerminals(
  kind: LineKind,
  first: LinkPoint,
  second: LinkPoint,
  { connections }: Pick<WorldDocument, 'connections'>,
): { connection: ConnectionRecord } | { error: string } {
  const noun = kind === 'pipe' ? 'Una tubería' : kind === 'hose' ? 'Una manguera' : 'Un cable';
  const [a, b] = [first.entity, second.entity];
  const [from, to] = [first.terminal, second.terminal];
  if (a === null || b === null || !from || !to) return { error: `${noun} va de una pieza a otra.` };
  // Un cable suelto sí puede unir dos bornes de la misma pieza: es un cortocircuito.
  if (a === b && (kind !== 'wire' || from === to)) return { error: 'Elige dos puntos distintos.' };
  const repeated = Object.values(connections).some((link) => {
    if (link.kind !== kind || !link.terminals) return false;
    const [start, end] = link.terminals;
    return (
      (link.a === a && link.b === b && start === from && end === to) ||
      (link.a === b && link.b === a && start === to && end === from)
    );
  });
  if (repeated) return { error: 'Esos dos puntos ya están unidos.' };
  return {
    connection: createConnection(kind, a, b, {
      anchorA: first.point,
      anchorB: second.point,
      terminals: [from, to],
    }),
  };
}
