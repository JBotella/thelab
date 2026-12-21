import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { PlayerInput } from '@/game/input/PlayerInput';
import type { Level } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSettingsStore } from '@/state/settingsStore';
import { isExploring, useSessionStore } from '@/state/sessionStore';

/** Antes que cualquier otro useFrame, para que todos vean el estado ya actualizado. */
const UPDATE_FIRST = -1;

/** Une entrada, simulación y cámara. Es el único punto que hace avanzar la partida. */
export function PlayerRig({ runtime, spawn }: { runtime: GameRuntime; spawn: Level['spawn'] }) {
  const inputRef = useRef<PlayerInput | null>(null);

  useEffect(() => {
    const input = new PlayerInput(spawn);
    inputRef.current = input;
    input.setEnabled(isExploring(useSessionStore.getState()));
    const unsubscribe = useSessionStore.subscribe((state, previous) => {
      if (isExploring(state) !== isExploring(previous)) input.setEnabled(isExploring(state));
      if (state.mode === 'explore' && previous.mode === 'build') runtime.player.escapeObstacles();
    });
    return () => {
      unsubscribe();
      input.dispose();
      inputRef.current = null;
    };
  }, [runtime, spawn]);

  useFrame(({ camera }, delta) => {
    const input = inputRef.current;
    if (!input) return;
    const { mode, active } = useSessionStore.getState();
    // En la portada y en la pausa todo espera, también la simulación.
    if (active) runtime.advance(delta * useSettingsStore.getState().timeScale, input.readIntent());
    // En construcción la cámara es de BuildCamera.
    if (mode !== 'explore') return;
    camera.position.set(...runtime.eye);
    camera.rotation.set(input.pitch, input.yaw, 0, 'YXZ');
  }, UPDATE_FIRST);

  return null;
}
