import type { ConnectionKind } from '@/entities/connections';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { measureWave, type WaveMeasure } from '@/systems/electricity/waveform';
import type { Page } from '@/systems/notebook/types';
import type { LessonContext } from './types';

/** rad/s a partir de los que algo gira de verdad. */
const TURNING = 0.2;

/** De vueltas por minuto a rad/s. */
export const rpm = (value: number) => (value * 2 * Math.PI) / 60;

export const isStopped = ({ lab }: LessonContext) => lab.phase === 'stopped';

export const all = ({ world }: LessonContext, type: string): EntityRecord[] =>
  Object.values(world.entities).filter((entity) => entity.type === type);

export const named = ({ world }: LessonContext, name: string): EntityRecord | undefined =>
  Object.values(world.entities).find((entity) => entity.name === name);

/** Lo que marca un aparato, por su nombre; null si no está o no mide. */
export function gauge(context: LessonContext, name: string, key: string): number | null {
  const piece = named(context, name);
  const reading = piece && context.lab.gaugeOf(piece.id);
  return reading?.quantities.find((quantity) => quantity.key === key)?.value ?? null;
}

/** Medidas de la página que cumplen una ley, con un margen, y con x distintas. */
export function goodRows(page: Page | null | undefined, law: (x: number) => number, slack = 0.04) {
  const good = (page?.rows ?? []).filter(([x, y]) => Math.abs(y / law(x) - 1) < slack);
  return new Set(good.map(([x]) => x.toPrecision(2))).size;
}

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

/** m que ha subido una pieza desde donde se construyó. */
export const riseOf = ({ lab }: LessonContext, { id, transform }: EntityRecord) =>
  (lab.poseOf(id) ?? transform).position[1] - transform.position[1];

export const SCOPE = 'electronic.oscilloscope';

/** Lo último que ha dibujado un canal del osciloscopio; null si aún no lleva tiempo bastante. */
export function waveOf(context: LessonContext, channel: 0 | 1, seconds = 1.5): WaveMeasure | null {
  const [scope] = all(context, SCOPE);
  const waves = scope && context.lab.readingOf(scope.id)?.waves;
  if (!waves) return null;
  const wanted = Math.min(waves.capacity, Math.round((waves.capacity / waves.seconds) * seconds));
  const samples = waves.channels[channel]!.slice(-wanted);
  return samples.length < wanted ? null : measureWave(samples);
}
