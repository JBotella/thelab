import { create } from 'zustand';
import { centerOf, unionBounds } from '@/core/geometry';
import { createId } from '@/core/id';
import { fragmentOf, normalize, withFragment, type Fragment } from '@/editor/fragment';
import { entityBounds } from '@/editor/transform';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { scaleAt } from '@/game/level/benches';
import { createWorkshop } from '@/game/level/workshop';
import { CURRENT_VERSION, parseLab, serializeLab } from '@/persistence/format';
import { selectStorage, type LabStorage } from '@/persistence/storage';
import { stopPlacing } from './editorActions';
import { getSelected, MY_BLUEPRINTS, useEditorStore } from './editorStore';
import { useSessionStore } from './sessionStore';
import { useWorldStore } from './worldStore';

/**
 * Construcciones que el jugador guarda para reutilizarlas en cualquier laboratorio. Cada una es
 * un laboratorio con solo esas piezas, a tamaño normal y apoyadas en el origen.
 */
interface BlueprintState {
  /** De más nueva a más antigua. */
  blueprints: readonly WorldDocument[];
  /** La que está cambiando de nombre. */
  renaming: string | null;
}

export const useBlueprintStore = create<BlueprintState>()(() => ({
  blueprints: [],
  renaming: null,
}));

const PREFIX = 'blueprint:';
/** Las distingue de los componentes allí donde se puede colocar cualquiera de los dos. */
export const blueprintKey = (id: string) => PREFIX + id;
export const isBlueprintKey = (key: string) => key.startsWith(PREFIX);

export const findBlueprint = (key: string) =>
  useBlueprintStore.getState().blueprints.find(({ id }) => blueprintKey(id) === key);

export const fragmentOfBlueprint = (blueprint: WorldDocument): Fragment =>
  fragmentOf(blueprint, Object.keys(blueprint.entities));

let storage: LabStorage;

async function attempt(action: () => Promise<void>, failure: string): Promise<void> {
  try {
    await action();
  } catch (error) {
    console.error(error);
    useSessionStore.setState({ notice: failure });
  }
}

const write = (blueprint: WorldDocument) =>
  attempt(
    () => storage.write(blueprint.id, serializeLab(blueprint, Date.now())),
    'No se ha podido guardar la construcción.',
  );

const setBlueprints = (change: (old: readonly WorldDocument[]) => readonly WorldDocument[]) =>
  useBlueprintStore.setState(({ blueprints }) => ({ blueprints: change(blueprints) }));

export async function startBlueprints(desktop: boolean): Promise<void> {
  storage = selectStorage(desktop, 'blueprints');
  await attempt(async () => {
    const saved = await Promise.all(
      (await storage.list()).map(async ({ id }) => {
        try {
          return [parseLab(await storage.read(id)).world];
        } catch (error) {
          // Una dañada no impide usar las demás.
          console.warn(`No se puede leer la construcción ${id}`, error);
          return [];
        }
      }),
    );
    setBlueprints(() => saved.flat());
  }, 'No se han podido leer tus construcciones.');
}

/** El primero libre: «Puente», «Puente 2», «Puente 3»… */
function freeName(name: string): string {
  const taken = new Set(useBlueprintStore.getState().blueprints.map((saved) => saved.name));
  let free = name;
  for (let i = 2; taken.has(free); i++) free = `${name} ${i}`;
  return free;
}

/** Tamaño al que se construye en el sitio donde están las piezas. */
const builtAt = (pieces: readonly EntityRecord[]) =>
  scaleAt(createWorkshop(), centerOf(unionBounds(pieces.map(entityBounds))), pieces);

/** Lo seleccionado, listo para colocarlo en otro sitio; null si no hay nada. */
export function selectionTemplate(): Fragment | null {
  const selected = getSelected();
  if (selected.length === 0) return null;
  const ids = selected.map(({ id }) => id);
  return normalize(fragmentOf(useWorldStore.getState().world, ids), builtAt(selected));
}

/** Guarda lo seleccionado y lo enseña en la biblioteca, listo para ponerle nombre. */
export function saveSelection(): void {
  const selected = getSelected();
  const template = selectionTemplate();
  if (!template) return;
  const empty: WorldDocument = {
    schemaVersion: CURRENT_VERSION,
    id: createId(),
    name: freeName(selected.length === 1 ? selected[0]!.name : 'Construcción'),
    simulation: useWorldStore.getState().world.simulation,
    entities: {},
    connections: {},
    running: [],
    controls: {},
    programs: {},
  };
  const blueprint = withFragment(empty, template);
  setBlueprints((old) => [blueprint, ...old]);
  useBlueprintStore.setState({ renaming: blueprint.id });
  useEditorStore.setState({ category: MY_BLUEPRINTS });
  void write(blueprint);
}

export const startRenaming = (id: string | null) => useBlueprintStore.setState({ renaming: id });

/** Con un nombre vacío se queda el que tenía. */
export function renameBlueprint(blueprint: WorldDocument, name: string): void {
  startRenaming(null);
  if (!name || name === blueprint.name) return;
  const renamed = { ...blueprint, name };
  setBlueprints((old) => old.map((saved) => (saved === blueprint ? renamed : saved)));
  void write(renamed);
}

export function deleteBlueprint({ id }: WorldDocument): void {
  if (useEditorStore.getState().placing === blueprintKey(id)) stopPlacing();
  setBlueprints((old) => old.filter((saved) => saved.id !== id));
  void attempt(() => storage.remove(id), 'No se ha podido eliminar la construcción.');
}
