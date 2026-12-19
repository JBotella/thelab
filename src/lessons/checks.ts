import type { ConnectionKind } from '@/entities/connections';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { LessonContext } from './types';

/** rad/s a partir de los que algo gira de verdad. */
const TURNING = 0.2;

/** De vueltas por minuto a rad/s. */
export const rpm = (value: number) => (value * 2 * Math.PI) / 60;

export const isStopped = ({ lab }: LessonContext) => lab.phase === 'stopped';

export const all = ({ world }: LessonContext, type: string): EntityRecord[] =>
  Object.values(world.entities).filter((entity) => entity.type === type);

/** Las piezas de un tipo montadas en otra de tipo `holder`. */
export const mounted = ({ world }: LessonContext, type: string, holder: string): EntityRecord[] =>
  Object.values(world.connections).flatMap(({ kind, a, b }) => {
    const [piece, base] = [world.entities[a], b === null ? undefined : world.entities[b]];
    const holds = kind === 'weld' || kind === 'hinge';
    return holds && piece?.type === type && base?.type === holder ? [piece] : [];
  });

/** rad/s, sin importar el sentido. */
export const spinOf = ({ lab }: LessonContext, entity: EntityRecord | undefined) =>
  entity ? Math.abs(lab.motionOf(entity.id).spin) : 0;

export const isTurning = (context: LessonContext, entity: EntityRecord | undefined) =>
  spinOf(context, entity) > TURNING;

/** A */
export const currentOf = ({ lab }: LessonContext, { id }: EntityRecord) =>
  Math.abs(lab.readingOf(id)?.current ?? 0);

/** Hay una unión de esa clase entre dos piezas distintas de ese tipo. */
export const hasLink = ({ world }: LessonContext, wanted: ConnectionKind, type: string): boolean =>
  Object.values(world.connections).some(
    ({ kind, a, b }) =>
      kind === wanted &&
      b !== null &&
      world.entities[a]?.type === type &&
      world.entities[b]?.type === type,
  );

/** Bornes que ya tienen algún cable, de todos los de las piezas de esos tipos. */
export function wiredTerminals(
  context: LessonContext,
  types: readonly string[],
): readonly [done: number, total: number] {
  const wired = new Set<string>();
  for (const { kind, a, b, terminals } of Object.values(context.world.connections)) {
    if (b === null || !terminals) continue;
    // Un cable de enchufe une los dos bornes de cada pieza.
    [a, b].forEach((id, i) => wired.add(kind === 'cord' ? id : `${id} ${terminals[i]}`));
  }
  let [done, total] = [0, 0];
  for (const type of types) {
    const pieces = all(context, type);
    // Aún falta la pieza: cuentan los bornes que tendrá.
    if (pieces.length === 0) total += 2;
    for (const { id, params } of pieces) {
      for (const terminal of getPart(type).electrical!(params).ports[0]!) {
        total++;
        if (wired.has(id) || wired.has(`${id} ${terminal.id}`)) done++;
      }
    }
  }
  return [done, total];
}

export const isFullyWired = (context: LessonContext, types: readonly string[]) => {
  const [done, total] = wiredTerminals(context, types);
  return done === total;
};

/** Pista común a todas las lecciones con cables. */
export const WIRING =
  'Pulsa C, haz clic en un borne y después en el otro. Al acabar, elige «Seleccionar», arriba.';

export const BULB = 'electric.bulb';

export const litBulbs = (context: LessonContext) =>
  all(context, BULB).filter((bulb) => context.lab.brightnessOf(bulb) > 0.8).length;
