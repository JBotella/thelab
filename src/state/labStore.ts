import { create } from 'zustand';
import { createId } from '@/core/id';
import { createHistory } from '@/editor/history';
import type { WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { parseLab, serializeLab } from '@/persistence/format';
import { selectStorage, type LabStorage, type LabSummary } from '@/persistence/storage';
import { useEditorStore } from './editorStore';
import { stop } from './simulationActions';
import { useWorldStore } from './worldStore';

const AUTOSAVE_DELAY_MS = 1000;

interface LabState {
  /** Ya se ha decidido qué laboratorio abrir. */
  loaded: boolean;
  labs: readonly LabSummary[];
  status: 'saved' | 'pending' | 'failed';
  /** Último problema, para enseñárselo al jugador. */
  error: string | null;
}

export const useLabStore = create<LabState>()(() => ({
  loaded: false,
  labs: [],
  status: 'saved',
  error: null,
}));

let storage: LabStorage;
let savedWorld: WorldDocument;
let timer: ReturnType<typeof setTimeout> | undefined;
/** Los guardados van en fila: uno lento no puede pisar a otro posterior. */
let queue: Promise<void> = Promise.resolve();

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
    dragging: false,
    grabbing: false,
    linkStart: null,
  });
  stop();
  useWorldStore.setState(createHistory(world));
  useLabStore.setState({ status: 'saved' });
}

export function saveNow(): Promise<void> {
  clearTimeout(timer);
  const world = currentWorld();
  if (world === savedWorld) return queue;
  // Se envía ya, sin esperar a un await previo, para que también sirva al cerrar la ventana.
  const writing = storage.write(world.id, serializeLab(world, Date.now()));
  queue = Promise.all([queue, writing]).then(
    () => {
      savedWorld = world;
      if (currentWorld() === world) useLabStore.setState({ status: 'saved', error: null });
    },
    (error: unknown) => {
      console.error(error);
      useLabStore.setState({
        status: 'failed',
        error: 'No se ha podido guardar. Se volverá a intentar con el próximo cambio.',
      });
    },
  );
  return queue;
}

function scheduleSave(): void {
  const { world, editBase } = useWorldStore.getState();
  if (editBase || world === savedWorld) return;
  useLabStore.setState({ status: 'pending' });
  clearTimeout(timer);
  timer = setTimeout(saveNow, AUTOSAVE_DELAY_MS);
}

/** Abre el último laboratorio y activa el autoguardado. */
export async function startLabs(desktop: boolean): Promise<void> {
  storage = selectStorage(desktop);
  // Uno nuevo no se guarda hasta que el jugador lo cambia.
  savedWorld = currentWorld();
  await attempt(async () => {
    await refresh();
    const [latest] = useLabStore.getState().labs;
    if (latest) show(parseLab(await storage.read(latest.id)).world);
  });
  useLabStore.setState({ loaded: true });

  useWorldStore.subscribe(scheduleSave);
  window.addEventListener('pagehide', () => void saveNow());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void saveNow();
  });
}

export const openLab = (id: string) =>
  attempt(async () => {
    await saveNow();
    show(parseLab(await storage.read(id)).world);
    await refresh();
  });

export const newLab = () =>
  attempt(async () => {
    await saveNow();
    show(createStarterWorld());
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
    await saveNow();
    await refresh();
  });

/** Descarga el laboratorio como archivo, para compartirlo o llevarlo a otro equipo. */
export const exportLab = (id: string) =>
  attempt(async () => {
    const { world, savedAt } = parseLab(await storage.read(id));
    const url = URL.createObjectURL(new Blob([serializeLab(world, savedAt)]));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${world.name.replace(/[\\/:*?"<>|]/g, '_')}.thelab.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  });

/** Siempre entra como copia: importar nunca pisa un laboratorio existente. */
export const importLab = (file: File) =>
  attempt(async () => {
    const world = { ...parseLab(await file.text()).world, id: createId() };
    await saveNow();
    await storage.write(world.id, serializeLab(world, Date.now()));
    show(world);
    await refresh();
  });
