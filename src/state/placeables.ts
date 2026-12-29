import type { Fragment } from '@/editor/fragment';
import { createEntity, getPart, mountOf, hasPart } from '@/entities/registry';
import { findBlueprint, fragmentOfBlueprint, useBlueprintStore } from './blueprintStore';
import { models } from '@/game/level/drones';
import { buildExperiment, findExperiment } from '@/game/level/experiments';
import { DRAWN, getDrawn } from './sketch';
import { CLIPBOARD, getCopied } from './clipboard';

/** Lo que se puede colocar en el laboratorio: un componente, una construcción guardada, lo copiado o lo dibujado. */
export interface Placeable {
  readonly name: string;
  readonly icon: string;
  /** Se monta en ejes y motores. */
  readonly mounts: boolean;
  /** Las piezas que se añaden, como plantilla. */
  readonly build: () => Fragment;
}

/** Las distingue de los componentes y de las construcciones del jugador. */
const MODEL = 'model:';
export const modelKey = (id: string) => MODEL + id;

/** null si ya no existe: la hotbar puede recordar una construcción borrada. */
export function findPlaceable(key: string): Placeable | null {
  if (hasPart(key)) {
    const { name } = getPart(key);
    const build = () => ({
      entities: [createEntity(key)],
      connections: [],
      controls: {},
      programs: {},
    });
    return { name, icon: key, mounts: mountOf(createEntity(key)) === 'hinge', build };
  }
  const model = models.find(({ id }) => modelKey(id) === key);
  if (model) return { ...placeableOf(model.name, model.create()), icon: 'automation.autopilot' };
  const found = key.startsWith(MODEL) ? findExperiment(key.slice(MODEL.length)) : undefined;
  if (found) {
    const { table, experiment } = found;
    const { fragment } = buildExperiment(experiment);
    return { ...placeableOf(experiment.name, fragment), icon: table.category };
  }
  if (key === CLIPBOARD) {
    const copied = getCopied();
    return copied && placeableOf('Copia', copied);
  }
  if (key === DRAWN) {
    const drawn = getDrawn();
    return (
      drawn &&
      placeableOf(drawn.name, { entities: [drawn], connections: [], controls: {}, programs: {} })
    );
  }
  const blueprint = findBlueprint(key);
  return blueprint ? placeableOf(blueprint.name, fragmentOfBlueprint(blueprint)) : null;
}

function placeableOf(name: string, fragment: Fragment): Placeable {
  const only = fragment.entities.length === 1 ? fragment.entities[0] : undefined;
  return {
    name,
    icon: only?.type ?? 'blueprints',
    mounts: only !== undefined && mountOf(only) === 'hinge',
    build: () => fragment,
  };
}

/** Igual, pero se entera de las construcciones que se leen, cambian de nombre o se borran. */
export function usePlaceable(key: string | null): Placeable | null {
  useBlueprintStore((state) => state.blueprints);
  return key === null ? null : findPlaceable(key);
}
