import { SUBSTANCES } from '@/entities/substances';
import type { EntityId } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { formatGrams } from '@/state/dose';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';

/** Echa un sólido en un recipiente que se está usando, y lo cuenta. Sin gramos, una cucharada. */
export function addTo(
  runtime: GameRuntime,
  id: EntityId,
  substance: number,
  wanted: number | null,
): void {
  const grams = runtime.spoon(id, substance, wanted);
  const name = SUBSTANCES[substance]!.name.toLowerCase();
  if (grams > 0) {
    const spoonful = { id, substance, since: performance.now() };
    useSessionStore.setState({ notice: `Has echado ${formatGrams(grams)} de ${name}.`, spoonful });
    return;
  }
  const entity = useWorldStore.getState().world.entities[id];
  const isDry = !entity || runtime.mixtureOf(entity)!.volume <= 0;
  const notice = isDry ? 'Está vacío: vierte antes un líquido.' : `Ya no admite más ${name}.`;
  useSessionStore.setState({ notice });
}
