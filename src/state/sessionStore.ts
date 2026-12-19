import { create } from 'zustand';
import type { Vec3 } from '@/core/math';
import type { EntityId } from '@/entities/types';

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
  /** explore: primera persona con el ratón capturado. build: cámara libre con cursor. */
  mode: 'explore' | 'build';
  /** false: se muestra la portada (o la pausa). */
  active: boolean;
  /** Pieza de una máquina que el jugador tiene delante y puede encender o apagar. */
  aimed: EntityId | null;
  pointerLockFailed: boolean;
  statsVisible: boolean;
  stats: FrameStats | null;
}

export const useSessionStore = create<SessionState>()(() => ({
  ready: false,
  mode: 'explore',
  active: false,
  aimed: null,
  pointerLockFailed: false,
  statsVisible: false,
  stats: null,
}));

export const isExploring = ({ mode, active }: SessionState) => active && mode === 'explore';

export function enterBuild(): void {
  useSessionStore.setState({ mode: 'build', active: true, pointerLockFailed: false });
  // El estado cambia antes de soltar el ratón: así no se interpreta como una pausa.
  if (document.pointerLockElement) document.exitPointerLock();
}

/** El modo cambia cuando el navegador confirma la captura (ver usePointerLock). */
export function enterExplore(): void {
  // Los navegadores antiguos no devuelven promesa; el fallo llega por pointerlockerror.
  Promise.resolve(document.body.requestPointerLock()).catch(reportPointerLockFailure);
}

export function reportPointerLockFailure(): void {
  useSessionStore.setState({ active: false, pointerLockFailed: true });
}

export const pause = () => useSessionStore.setState({ active: false });
