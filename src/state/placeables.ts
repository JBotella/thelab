import type { Fragment } from '@/editor/fragment';
import { createEntity, getPart, hasPart } from '@/entities/registry';
import { findBlueprint, fragmentOfBlueprint, useBlueprintStore } from './blueprintStore';

/** Lo que se puede colocar en el laboratorio: un componente o una construcción guardada. */
export interface Placeable {
  readonly name: string;
  readonly icon: string;
  /** Se monta en ejes y motores. */
  readonly mounts: boolean;
  /** Las piezas que se añaden, como plantilla. */
  readonly build: () => Fragment;
}

/** null si ya no existe: la hotbar puede recordar una construcción borrada. */
export function findPlaceable(key: string): Placeable | null {
  if (hasPart(key)) {
    const { name, mount } = getPart(key);
    const build = () => ({
      entities: [createEntity(key)],
      connections: [],
      controls: {},
      programs: {},
    });
    return { name, icon: key, mounts: mount === 'hinge', build };
  }
  const blueprint = findBlueprint(key);
  if (!blueprint) return null;
  const pieces = Object.values(blueprint.entities);
  const only = pieces.length === 1 ? pieces[0] : undefined;
  return {
    name: blueprint.name,
    icon: only?.type ?? 'blueprints',
    mounts: only !== undefined && getPart(only.type).mount === 'hinge',
    build: () => fragmentOfBlueprint(blueprint),
  };
}

/** Igual, pero se entera de las construcciones que se leen, cambian de nombre o se borran. */
export function usePlaceable(key: string | null): Placeable | null {
  useBlueprintStore((state) => state.blueprints);
  return key === null ? null : findPlaceable(key);
}
