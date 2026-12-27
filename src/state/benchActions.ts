import { centerOf } from '@/core/geometry';
import * as history from '@/editor/history';
import { growthOf, toRealSize } from '@/editor/benchSize';
import { entityBounds } from '@/editor/transform';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { isOnBench } from '@/game/level/benches';
import { createWorkshop } from '@/game/level/workshop';
import type { Level } from '@/game/level/types';
import { useSessionStore } from './sessionStore';
import { isStopped } from './simulationStore';
import { fitsRoom } from './solidRoom';
import { useWorldStore } from './worldStore';

let level: Level | null = null;

const isPlaced = (entity: EntityRecord) =>
  isOnBench((level ??= createWorkshop()), centerOf(entityBounds(entity)));

/** Cuántas piezas siguen a escala 1:5 en las mesas, cuando las de verdad son mayores. */
export const countUndersized = ({ entities }: Pick<WorldDocument, 'entities'>): number =>
  Object.values(entities).filter((entity) => growthOf(entity) > 1 && isPlaced(entity)).length;

/** Las pone todas a su tamaño, en un solo paso que se deshace. */
export function resizeBenches(): void {
  if (!isStopped()) return;
  const before = useWorldStore.getState().world;
  const { world, resized, cramped } = toRealSize(before, isPlaced, fitsRoom);
  if (resized > 0) useWorldStore.setState((state) => history.commit(state, world));
  const names = [...new Set(cramped.map(({ name }) => `«${name}»`))].slice(0, 3).join(', ');
  const left =
    cramped.length === 0
      ? ''
      : ` No caben donde están: ${names}${cramped.length > 3 ? '…' : ''}. Sepáralos y vuelve a pulsar.`;
  const done = resized === 1 ? '1 pieza a su tamaño.' : `${resized} piezas a su tamaño.`;
  useSessionStore.setState({ notice: `${resized > 0 ? done : ''}${left}`.trim() });
}
