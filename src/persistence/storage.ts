import { parseLab } from './format';

export interface LabSummary {
  readonly id: string;
  readonly name: string;
  readonly savedAt: number;
  readonly pieces: number;
}

/** Dónde viven los laboratorios. Trabaja con texto; el formato es cosa de format.ts. */
export interface LabStorage {
  list(): Promise<LabSummary[]>;
  read(id: string): Promise<string>;
  write(id: string, content: string): Promise<void>;
  remove(id: string): Promise<void>;
}

/** Versión de escritorio: archivos en una carpeta, a través de desktop/server.cjs. */
const desktopStorage: LabStorage = {
  list: async () => (await request('/api/labs')).json(),
  read: async (id) => (await request(`/api/labs/${id}`)).text(),
  write: async (id, content) => {
    // keepalive deja terminar el guardado al cerrar la ventana; solo admite 64 KB.
    const keepalive = content.length < 60_000;
    await request(`/api/labs/${id}`, { method: 'PUT', body: content, keepalive });
  },
  remove: async (id) => {
    await request(`/api/labs/${id}`, { method: 'DELETE' });
  },
};

async function request(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(await response.text());
  return response;
}

const PREFIX = 'the-lab/labs/';

/** En el navegador, sin servidor: almacenamiento local. */
const browserStorage: LabStorage = {
  list: async () =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith(PREFIX))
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
    const content = localStorage.getItem(PREFIX + id);
    if (content === null) throw new Error('No existe ese laboratorio');
    return content;
  },
  write: async (id, content) => localStorage.setItem(PREFIX + id, content),
  remove: async (id) => localStorage.removeItem(PREFIX + id),
};

export const selectStorage = (desktop: boolean) => (desktop ? desktopStorage : browserStorage);
