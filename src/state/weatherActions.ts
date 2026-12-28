import { isLightOn, rulesOf, type LightZone } from '@/entities/simulation';
import { weatherOf } from '@/entities/weather';
import { setRules } from './editorActions';
import { enterBuild, isExploring, useSessionStore } from './sessionStore';
import { useSettingsPanel } from './settingsStore';
import { useWorldStore } from './worldStore';

const currentRules = () => rulesOf(useWorldStore.getState().world.simulation);

export function isZoneLit(zone: LightZone): boolean {
  const rules = currentRules();
  return isLightOn(rules.lights, zone, weatherOf(rules).dark);
}

export const setLight = (zone: LightZone, on: boolean) =>
  setRules({ lights: { ...currentRules().lights, [zone]: on } });

export const toggleLight = (zone: LightZone) => setLight(zone, !isZoneLit(zone));

/** Las farolas vuelven a encenderse solas al anochecer. */
export function setYardAutomatic(): void {
  const lights = Object.entries(currentRules().lights).filter(([zone]) => zone !== 'yard');
  setRules({ lights: Object.fromEntries(lights) });
}

/** Abre los mandos de algo del escenario. A pie hace falta el cursor: se pasa a construir. */
export function showControls(
  tab: 'weather' | 'planetarium',
  focus: 'city' | 'sky' | null = null,
): void {
  if (isExploring(useSessionStore.getState())) enterBuild();
  useSettingsPanel.setState({ open: true, tab, focus });
}
