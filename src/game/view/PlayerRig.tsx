import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Euler, PerspectiveCamera, Quaternion, type Camera } from 'three';
import { dampFactor, lerp } from '@/core/math';
import { zoomedFov } from '@/game/input/zoom';
import { PlayerInput } from '@/game/input/PlayerInput';
import type { Level } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSettingsStore } from '@/state/settingsStore';
import { isExploring, useSessionStore } from '@/state/sessionStore';

/** Antes que cualquier otro useFrame, para que todos vean el estado ya actualizado. */
const UPDATE_FIRST = -1;

const facing = new Quaternion();
const heading = new Euler();

/** Lo deprisa que la vista llega al zoom pedido, en 1/s. */
const ZOOM_RESPONSE = 14;

/** Lleva la cámara hacia un campo de visión. */
function setFov(camera: Camera, fov: number, part: number): void {
  if (!(camera instanceof PerspectiveCamera) || camera.fov === fov) return;
  const next = lerp(camera.fov, fov, part);
  camera.fov = Math.abs(next - fov) < 0.01 ? fov : next;
  camera.updateProjectionMatrix();
}

/** Une entrada, simulación y cámara. Es el único punto que hace avanzar la partida. */
export function PlayerRig({ runtime, spawn }: { runtime: GameRuntime; spawn: Level['spawn'] }) {
  const inputRef = useRef<PlayerInput | null>(null);
  const wasRiding = useRef(false);

  useEffect(() => {
    const input = new PlayerInput(spawn);
    inputRef.current = input;
    input.setEnabled(isExploring(useSessionStore.getState()));
    const unsubscribe = useSessionStore.subscribe((state, previous) => {
      if (isExploring(state) !== isExploring(previous)) input.setEnabled(isExploring(state));
      if (state.returns !== previous.returns) {
        const { yaw, pitch } = state.destination ?? spawn;
        [input.yaw, input.pitch] = [yaw, pitch];
        wasRiding.current = false;
      }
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
    const { mode, active, zoom } = useSessionStore.getState();
    // Al construir la vista es siempre la normal.
    const part = mode === 'explore' ? dampFactor(ZOOM_RESPONSE, delta) : 1;
    setFov(camera, zoomedFov(useSettingsStore.getState().fov, zoom), part);
    // En la portada y en la pausa todo espera, también la simulación.
    if (active) runtime.advance(delta * useSettingsStore.getState().timeScale, input.readIntent());
    // En construcción la cámara es de BuildCamera.
    if (mode !== 'explore') return;
    const { seat } = runtime;
    if (seat) facing.set(...seat.rotation);
    if ((seat !== null) !== wasRiding.current) {
      wasRiding.current = seat !== null;
      // Dentro, la mirada es respecto al coche; al bajar se sigue mirando hacia el mismo lado.
      if (seat) [input.yaw, input.pitch] = [0, -0.12];
      else input.yaw += heading.setFromQuaternion(facing, 'YXZ').y;
    }
    camera.position.set(...(seat?.position ?? runtime.eye));
    camera.rotation.set(input.pitch, input.yaw, 0, 'YXZ');
    if (seat) camera.quaternion.premultiply(facing);
  }, UPDATE_FIRST);

  return null;
}
