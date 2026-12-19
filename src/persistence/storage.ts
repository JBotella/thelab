import { parseLab } from './format';

export interface LabSummary {
  readonly id: string;
  readonly name: string;
  readonly savedAt: number;
  readonly pieces: number;
}

/** Una construcción guardada es un laboratorio pequeño: mismo formato, en otra carpeta. */
export type Collection = 'labs' | 'blueprints';

/** Dónde viven los laboratorios. Trabaja con texto; el formato es cosa de format.ts. */
export interface LabStorage {
  list(): Promise<LabSummary[]>;
  read(id: string): Promise<string>;
  write(id: string, content: string): Promise<void>;
  remove(id: string): Promise<void>;
}

/** Versión de escritorio: archivos en una carpeta, a través de desktop/server.cjs. */
const desktopStorage = (collection: Collection): LabStorage => ({
  list: async () => (await request(`/api/${collection}`)).json(),
  read: async (id) => (await request(`/api/${collection}/${id}`)).text(),
  write: async (id, content) => {
    // keepalive deja terminar el guardado al cerrar la ventana; solo admite 64 KB.
    const keepalive = content.length < 60_000;
    await request(`/api/${collection}/${id}`, { method: 'PUT', body: content, keepalive });
  },
  remove: async (id) => {
    await request(`/api/${collection}/${id}`, { method: 'DELETE' });
  },
});

async function request(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(await response.text());
  return response;
}

/** En el navegador, sin servidor: almacenamiento local. */
const browserStorage = (prefix: string): LabStorage => ({
  list: async () =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith(prefix))
      .flatMap((key) => {
        try {
          const { savedAt, world } = parseLab(localStorage.getItem(key)!);
          const pieces = Object.keys(world.entities).length;
          return [{ id: world.id, name: world.name, savedAt, pieces }];
        } catch {
          return [];
        }
      })
      .sort((a, b) => b.savedAt - a.savedAt),
  read: async (id) => {
    const content = localStorage.getItem(prefix + id);
    if (content === null) throw new Error('No existe ese archivo');
    return content;
  },
  write: async (id, content) => localStorage.setItem(prefix + id, content),
  remove: async (id) => localStorage.removeItem(prefix + id),
});

export const selectStorage = (desktop: boolean, collection: Collection): LabStorage =>
  desktop ? desktopStorage(collection) : browserStorage(`the-lab/${collection}/`);
