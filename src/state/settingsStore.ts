import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Preferencias del jugador en este equipo. No forman parte de ningún laboratorio. */
interface Settings {
  autosave: boolean;
  /** Los engranajes se colocan solos junto al vecino. */
  gearMagnet: boolean;
}

export const useSettingsStore = create<Settings>()(
  persist((): Settings => ({ autosave: true, gearMagnet: false }), {
    name: 'the-lab/settings',
    version: 1,
  }),
);
