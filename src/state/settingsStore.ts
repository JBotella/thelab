import type { KeyChanges } from '@/core/keys';
import { limitKey, maxOf, type LimitChanges } from '@/entities/limits';
import { DEFAULT_LOOK, type Look } from '@/entities/appearance';
import type { ParamSpec } from '@/entities/types';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Calidad de imagen. Automática: baja la resolución si el equipo no llega a ir fluido. */
export type GraphicsQuality = 'auto' | 'high' | 'medium' | 'low';

/** Cómo se pilota un avión: con el ratón de palanca, yendo hacia donde se mira, o solo con teclas. */
export type FlightMode = 'stick' | 'aim' | 'keys';

/** Preferencias del jugador en este equipo. No forman parte de ningún laboratorio. */
export interface Settings {
  autosave: boolean;
  /** Los engranajes se colocan solos junto al vecino. */
  gearMagnet: boolean;

  quality: GraphicsQuality;
  /** Con la automática, de 0 a 1: la resolución a la que iba fluido la última vez. */
  sharpness: number;
  /** Grados de campo de visión vertical. */
  fov: number;

  /** Veces la sensibilidad normal del ratón. */
  mouseSensitivity: number;
  /** Mover el ratón hacia arriba hace mirar hacia abajo. */
  invertY: boolean;
  flightMode: FlightMode;
  /** Verse desde detrás, a pie y en lo que se conduce. */
  thirdPerson: boolean;
  /** kg de quien juega, para la báscula de los otros mundos. */
  bodyMass: number;
  /** Cómo se ve quien juega. */
  look: Look;
  /** Teclas que no son las de entrada. */
  keys: KeyChanges;
  /** Máximos de las piezas que el jugador ha cambiado. */
  limits: LimitChanges;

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
  sharpness: 0.5,
  fov: 72,
  mouseSensitivity: 1,
  invertY: false,
  flightMode: 'stick',
  thirdPerson: false,
  bodyMass: 80,
  look: DEFAULT_LOOK,
  keys: {},
  limits: {},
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

/** Cambia el máximo de un parámetro; con el de serie, deja de guardarse. */
export const changeLimit = (type: string, spec: ParamSpec, value: number) =>
  useSettingsStore.setState(({ limits }) => {
    const name = limitKey(type, spec.key);
    const others = Object.fromEntries(Object.entries(limits).filter(([key]) => key !== name));
    const chosen = maxOf(type, spec, { [name]: value });
    return { limits: chosen === spec.max ? others : { ...others, [name]: chosen } };
  });
export const resetLimits = () => useSettingsStore.setState({ limits: {} });

export const changeSettings = (changes: Partial<Settings>) => useSettingsStore.setState(changes);

/** Vuelve a dejar como de entrada lo que se ve, se oye y se controla, sin tocar lo demás. */
export function resetPreferences(): void {
  const { autosave, gearMagnet, keys, limits, look, bodyMass } = useSettingsStore.getState();
  useSettingsStore.setState({
    ...DEFAULT_SETTINGS,
    autosave,
    gearMagnet,
    keys,
    limits,
    look,
    bodyMass,
  });
}

/** Si está abierto el panel de configuración. */
export type SettingsTab =
  'lab' | 'weather' | 'planetarium' | 'look' | 'graphics' | 'sound' | 'game' | 'limits' | 'keys';
export const useSettingsPanel = create<{
  open: boolean;
  tab: SettingsTab;
  /** Se abre listo para escribir la ciudad. */
  focus: 'city' | null;
}>(() => ({
  open: false,
  tab: 'lab',
  focus: null,
}));
export const openSettings = () => useSettingsPanel.setState({ open: true });
export const closeSettings = () => useSettingsPanel.setState({ open: false, focus: null });
