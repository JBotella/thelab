import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { PlayerInput } from '@/game/input/PlayerInput';
import type { Level } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from '@/state/sessionStore';

/** Antes que cualquier otro useFrame, para que todos vean el estado ya actualizado. */
const UPDATE_FIRST = -1;

/** Une entrada, simulación y cámara. Es el único punto que hace avanzar la partida. */
export function PlayerRig({ runtime, spawn }: { runtime: GameRuntime; spawn: Level['spawn'] }) {
  const inputRef = useRef<PlayerInput | null>(null);

  useEffect(() => {
    const input = new PlayerInput(spawn);
    inputRef.current = input;
    input.setEnabled(useSessionStore.getState().playing);
    const unsubscribe = useSessionStore.subscribe(({ playing }, previous) => {
      if (playing !== previous.playing) input.setEnabled(playing);
    });
    return () => {
      unsubscribe();
      input.dispose();
      inputRef.current = null;
    };
  }, [spawn]);

  useFrame(({ camera }, delta) => {
    const input = inputRef.current;
    if (!input) return;
    const alpha = runtime.advance(delta, input.readIntent());
    camera.position.set(...runtime.player.eyeAt(alpha));
    camera.rotation.set(input.pitch, input.yaw, 0, 'YXZ');
  }, UPDATE_FIRST);

  return null;
}
