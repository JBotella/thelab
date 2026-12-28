import type { KeyChanges } from '@/core/keys';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Calidad de imagen. Automática: baja la resolución si el equipo no llega a ir fluido. */
export type GraphicsQuality = 'auto' | 'high' | 'medium' | 'low';

/** Preferencias del jugador en este equipo. No forman parte de ningún laboratorio. */
export interface Settings {
  autosave: boolean;
  /** Los engranajes se colocan solos junto al vecino. */
  gearMagnet: boolean;

  quality: GraphicsQuality;
  /** Grados de campo de visión vertical. */
  fov: number;

  /** Veces la sensibilidad normal del ratón. */
  mouseSensitivity: number;
  /** Mover el ratón hacia arriba hace mirar hacia abajo. */
  invertY: boolean;
  /** Teclas que no son las de entrada. */
  keys: KeyChanges;

  /** Veces la velocidad real a la que pasa el tiempo en el laboratorio. */
  timeScale: number;

  /** De 0 a 1. */
  volume: number;
  /** De 0 a 1, sobre el general: motores y lo que se mueve. */
  machineVolume: number;
  /** De 0 a 1, sobre el general: botones, colocar y quitar piezas. */
  interfaceVolume: number;
  muted: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  autosave: true,
  gearMagnet: false,
  quality: 'auto',
  fov: 72,
  mouseSensitivity: 1,
  invertY: false,
  keys: {},
  timeScale: 1,
  volume: 0.7,
  machineVolume: 0.8,
  interfaceVolume: 0.6,
  muted: false,
};

export const useSettingsStore = create<Settings>()(
  // Las preferencias guardadas antes de añadir una nueva se completan con su valor de entrada.
  persist((): Settings => DEFAULT_SETTINGS, { name: 'the-lab/settings', version: 1 }),
);

export const changeSettings = (changes: Partial<Settings>) => useSettingsStore.setState(changes);

/** Vuelve a dejar como de entrada lo que se ve, se oye y se controla, sin tocar lo demás. */
export function resetPreferences(): void {
  const { autosave, gearMagnet, keys } = useSettingsStore.getState();
  useSettingsStore.setState({ ...DEFAULT_SETTINGS, autosave, gearMagnet, keys });
}

/** Si está abierto el panel de configuración. */
export type SettingsTab =
  'lab' | 'weather' | 'planetarium' | 'graphics' | 'sound' | 'game' | 'keys';
export const useSettingsPanel = create<{
  open: boolean;
  tab: SettingsTab;
  /** Buscador del planetario en el que se empieza a escribir. */
  focus: 'city' | 'sky' | null;
}>(() => ({
  open: false,
  tab: 'lab',
  focus: null,
}));
export const openSettings = () => useSettingsPanel.setState({ open: true });
export const closeSettings = () => useSettingsPanel.setState({ open: false, focus: null });
