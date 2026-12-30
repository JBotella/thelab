import { create } from 'zustand';
import { createId } from '@/core/id';
import { createHistory } from '@/editor/history';
import type { WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { download } from '@/persistence/download';
import { parseLab, serializeLab } from '@/persistence/format';
import { selectStorage, type LabStorage, type LabSummary } from '@/persistence/storage';
import { withMoment } from './daylight';
import { renameWorld } from './editorActions';
import { useEditorStore } from './editorStore';
import { useSessionStore } from './sessionStore';
import { stop } from './simulationActions';
import { useSettingsStore } from './settingsStore';
import { useWorldStore } from './worldStore';

const AUTOSAVE_DELAY_MS = 1000;

interface LabState {
  /** Ya se ha decidido qué laboratorio abrir. */
  loaded: boolean;
  labs: readonly LabSummary[];
  /** unsaved: hay cambios y toca guardarlos a mano. */
  status: 'saved' | 'unsaved' | 'saving' | 'failed';
  /** Lo que se hará cuando el jugador decida qué hacer con los cambios sin guardar. */
  leaving: (() => Promise<void>) | null;
  /** Último problema, para enseñárselo al jugador. */
  error: string | null;
}

export const useLabStore = create<LabState>()(() => ({
  loaded: false,
  labs: [],
  status: 'saved',
  leaving: null,
  error: null,
}));

let storage: LabStorage;
let savedWorld: WorldDocument;
let timer: ReturnType<typeof setTimeout> | undefined;
/** Los guardados van en fila: uno lento no puede pisar a otro posterior. */
let queue: Promise<void> = Promise.resolve();

const isAutomatic = () => useSettingsStore.getState().autosave;
const currentWorld = () => useWorldStore.getState().world;
const refresh = async () => useLabStore.setState({ labs: await storage.list() });

/** Ejecuta una acción del jugador y muestra el error si falla. */
async function attempt(action: () => Promise<void>): Promise<void> {
  try {
    useLabStore.setState({ error: null });
    await action();
  } catch (error) {
    useLabStore.setState({ error: error instanceof Error ? error.message : String(error) });
  }
}

function show(world: WorldDocument): void {
  clearTimeout(timer);
  savedWorld = world;
  useEditorStore.setState({
    selection: [],
    placing: null,
    sketching: null,
    dragging: false,
    grabbing: false,
    selectionBox: null,
    menu: null,
    linkStart: null,
  });
  stop();
  useWorldStore.setState(createHistory(world));
  useLabStore.setState({ status: 'saved' });
}

/** Avisa si algo venía dañado: el resto se abre igual. */
function readLab(content: string): WorldDocument {
  const { world, damaged } = parseLab(content);
  if (damaged > 0) {
    const what = damaged === 1 ? 'Una unión estaba dañada' : `${damaged} uniones estaban dañadas`;
    useSessionStore.setState({ notice: `${what} y se ha quitado. Lo demás está como lo dejaste.` });
  }
  return world;
}

export function saveNow(): Promise<void> {
  clearTimeout(timer);
  const world = currentWorld();
  if (world === savedWorld) return queue;
  useLabStore.setState({ status: 'saving' });
  // Se envía ya, sin esperar a un await previo, para que también sirva al cerrar la ventana.
  const writing = storage.write(world.id, serializeLab(withMoment(world), Date.now()));
  queue = Promise.all([queue, writing]).then(
    () => {
      savedWorld = world;
      if (currentWorld() === world) useLabStore.setState({ status: 'saved', error: null });
    },
    (error: unknown) => {
      console.error(error);
      useLabStore.setState({
        status: 'failed',
        error: 'No se ha podido guardar. Vuelve a intentarlo con el botón de guardar.',
      });
    },
  );
  return queue;
}

function scheduleSave(): void {
  const { world, editBase } = useWorldStore.getState();
  if (editBase || world === savedWorld) return;
  clearTimeout(timer);
  useLabStore.setState({ status: isAutomatic() ? 'saving' : 'unsaved' });
  if (isAutomatic()) timer = setTimeout(saveNow, AUTOSAVE_DELAY_MS);
}

/** Con el autoguardado, guarda lo pendiente. Sin él, los cambios esperan al jugador. */
const autosaveNow = () => (isAutomatic() ? saveNow() : queue);

/** Al activarlo se guarda en el acto lo que estuviera pendiente. */
export function setAutosave(autosave: boolean): void {
  useSettingsStore.setState({ autosave });
  clearTimeout(timer);
  if (autosave) void saveNow();
  else if (currentWorld() !== savedWorld) useLabStore.setState({ status: 'unsaved' });
}

/** Ejecuta `next`, que cierra el laboratorio abierto, sin perder nada por sorpresa. */
async function leave(next: () => Promise<void>): Promise<void> {
  await autosaveNow();
  if (currentWorld() !== savedWorld && !isAutomatic()) useLabStore.setState({ leaving: next });
  else await attempt(next);
}

export async function answerUnsaved(answer: 'save' | 'discard' | 'stay'): Promise<void> {
  const { leaving } = useLabStore.getState();
  useLabStore.setState({ leaving: null });
  if (!leaving || answer === 'stay') return;
  if (answer === 'save') {
    await saveNow();
    // Si no se ha podido guardar, el aviso ya está a la vista y no se pierde nada.
    if (currentWorld() !== savedWorld) return;
  }
  await attempt(leaving);
}

/** Abre el último laboratorio y activa el autoguardado. */
export async function startLabs(desktop: boolean): Promise<void> {
  storage = selectStorage(desktop, 'labs');
  // Uno nuevo no se guarda hasta que el jugador lo cambia.
  savedWorld = currentWorld();
  await attempt(async () => {
    await refresh();
    const [latest] = useLabStore.getState().labs;
    if (!latest) return;
    try {
      show(readLab(await storage.read(latest.id)));
    } catch (error) {
      // Lo que se ve es el de muestra: sin decirlo, parecería que se ha perdido todo.
      const why = error instanceof Error ? error.message : String(error);
      useSessionStore.setState({
        notice: `No se ha podido abrir «${latest.name}», pero sigue guardado. ${why}`,
      });
      throw error;
    }
  });
  useLabStore.setState({ loaded: true });

  useWorldStore.subscribe(scheduleSave);
  window.addEventListener('pagehide', () => void autosaveNow());
  window.addEventListener('beforeunload', (event) => {
    // El navegador pregunta si de verdad se quiere salir.
    if (!isAutomatic() && currentWorld() !== savedWorld) event.preventDefault();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void autosaveNow();
  });
}

export const openLab = (id: string) =>
  leave(async () => {
    show(readLab(await storage.read(id)));
    await refresh();
  });

/**
 * Abre un laboratorio guardado o, si todavía no existe, guarda y abre el que dé `create`. Si antes
 * hay que preguntar por los cambios sin guardar, `opened` espera a la respuesta.
 */
export const openOrCreate = (id: string, create: () => WorldDocument, opened: () => void) =>
  leave(async () => {
    await refresh();
    if (!useLabStore.getState().labs.some((lab) => lab.id === id)) {
      await storage.write(id, serializeLab(create(), Date.now()));
    }
    show(readLab(await storage.read(id)));
    await refresh();
    opened();
  });

export const newLab = () =>
  leave(async () => {
    show(createStarterWorld());
    await refresh();
  });

/** Cambia solo el nombre: ni la fecha ni lo construido. */
export const renameLab = (id: string, name: string) =>
  attempt(async () => {
    const title = name.trim().slice(0, 60);
    if (!title) return;
    if (id === currentWorld().id) {
      renameWorld(title);
      await saveNow();
    } else {
      const file = JSON.parse(await storage.read(id)) as { world: { name: string } };
      file.world.name = title;
      await storage.write(id, JSON.stringify(file));
    }
    await refresh();
  });

export const deleteLab = (id: string) =>
  attempt(async () => {
    if (id === currentWorld().id) {
      clearTimeout(timer);
      await queue;
      show(createStarterWorld());
    }
    await storage.remove(id);
    await refresh();
  });

export const refreshLabs = () =>
  attempt(async () => {
    await autosaveNow();
    await refresh();
  });

/** Descarga el laboratorio como archivo, para compartirlo o llevarlo a otro equipo. */
export const exportLab = (id: string) =>
  attempt(async () => {
    // Del abierto se exporta lo que se ve, aunque no esté guardado.
    const world =
      id === currentWorld().id ? currentWorld() : parseLab(await storage.read(id)).world;
    const name = `${world.name.replace(/[\\/:*?"<>|]/g, '_')}.thelab.json`;
    download(name, new Blob([serializeLab(world, Date.now())]));
  });

/** Siempre entra como copia: importar nunca pisa un laboratorio existente. */
export const importLab = (file: File) =>
  leave(async () => {
    const world = { ...parseLab(await file.text()).world, id: createId() };
    await storage.write(world.id, serializeLab(world, Date.now()));
    show(world);
    await refresh();
  });
