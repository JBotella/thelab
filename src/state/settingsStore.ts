import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Preferencias del jugador en este equipo. No forman parte de ningún laboratorio. */
interface Settings {
  autosave: boolean;
}

export const useSettingsStore = create<Settings>()(
  persist((): Settings => ({ autosave: true }), { name: 'the-lab/settings', version: 1 }),
);
