import { create } from 'zustand';
import type { Vec3 } from '@/core/math';

export interface FrameStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  position: Vec3;
}

/** Estado efímero de la sesión: no se guarda con el laboratorio. */
interface SessionState {
  /** La escena y la física están listas. */
  ready: boolean;
  /** El ratón está capturado y el jugador controla la cámara. */
  playing: boolean;
  pointerLockFailed: boolean;
  statsVisible: boolean;
  stats: FrameStats | null;
}

export const useSessionStore = create<SessionState>()(() => ({
  ready: false,
  playing: false,
  pointerLockFailed: false,
  statsVisible: false,
  stats: null,
}));
