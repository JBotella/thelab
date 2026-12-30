import { useFrame } from '@react-three/fiber';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { passDay } from '@/state/daylight';
import { useSessionStore } from '@/state/sessionStore';
import { useSettingsStore } from '@/state/settingsStore';

/** Hace pasar el día, si no está parado. Con el juego en pausa, espera. */
export function DayClock({ runtime }: { runtime: GameRuntime }) {
  useFrame((_, delta) => {
    if (!useSessionStore.getState().active || runtime.phase === 'paused') return;
    passDay(Math.min(delta, 0.1) * useSettingsStore.getState().timeScale);
  });
  return null;
}
