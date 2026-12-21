import { getPart } from '@/entities/registry';
import type { EntityId } from '@/entities/types';
import { useWorldStore } from '@/state/worldStore';

/** Por qué no se puede dejar ahí: se metería dentro de algo (null, el escenario). */
export function insideNotice(id: EntityId | null): string {
  const entity = id === null ? undefined : useWorldStore.getState().world.entities[id];
  const what = entity ? `«${getPart(entity.type).name}»` : 'el escenario';
  return `Ahí se metería dentro de ${what}: una pieza no puede ocupar el sitio de otra.`;
}
