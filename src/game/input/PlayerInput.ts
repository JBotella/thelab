import { clamp } from '@/core/math';
import type { PlayerIntent } from '@/game/player/Player';
import { useSettingsStore } from '@/state/settingsStore';

const SENSITIVITY = 0.0021;
const MAX_PITCH = Math.PI / 2 - 0.01;
/** Chrome emite a veces saltos enormes de movementX/Y; se descartan. */
const MAX_MOUSE_DELTA = 300;

/** Teclado y ratón. Usa `code` (posición física), así WASD funciona en cualquier teclado. */
export class PlayerInput {
  yaw: number;
  pitch: number;
  private readonly pressed = new Set<string>();
  private enabled = false;
  private readonly listeners = new AbortController();

  constructor(view: { yaw: number; pitch: number }) {
    this.yaw = view.yaw;
    this.pitch = view.pitch;

    const { signal } = this.listeners;
    window.addEventListener('keydown', this.onKeyDown, { signal });
    window.addEventListener('keyup', (event) => this.pressed.delete(event.code), { signal });
    window.addEventListener('blur', () => this.pressed.clear(), { signal });
    document.addEventListener('mousemove', this.onMouseMove, { signal });
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.pressed.clear();
  }

  readIntent(): PlayerIntent {
    const axis = (positive: string[], negative: string[]) =>
      Number(this.isDown(positive)) - Number(this.isDown(negative));
    return {
      forward: axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']),
      strafe: axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']),
      jump: this.isDown(['Space']),
      sprint: this.isDown(['ShiftLeft', 'ShiftRight']),
      yaw: this.yaw,
    };
  }

  dispose(): void {
    this.listeners.abort();
  }

  private isDown(codes: string[]): boolean {
    return codes.some((code) => this.pressed.has(code));
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (!this.enabled) return;
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    this.pressed.add(event.code);
  };

  private readonly onMouseMove = ({ movementX, movementY }: MouseEvent) => {
    if (!this.enabled) return;
    if (Math.abs(movementX) > MAX_MOUSE_DELTA || Math.abs(movementY) > MAX_MOUSE_DELTA) return;
    const { mouseSensitivity, invertY } = useSettingsStore.getState();
    const turn = SENSITIVITY * mouseSensitivity;
    this.yaw -= movementX * turn;
    this.pitch = clamp(this.pitch - movementY * turn * (invertY ? -1 : 1), -MAX_PITCH, MAX_PITCH);
  };
}
