import { clamp } from '@/core/math';
import type { PlayerIntent } from '@/game/player/Player';
import { actionIds, type ActionId } from '@/core/keys';
import { codeFor, isKey } from '@/state/keys';
import { useSessionStore } from '@/state/sessionStore';
import { useSettingsStore } from '@/state/settingsStore';

const SENSITIVITY = 0.0021;
/** Parte del recorrido de la palanca de un avión por cada px. */
const STICK_REACH = 0.006;
const MAX_PITCH = Math.PI / 2 - 0.01;
/** Chrome emite a veces saltos enormes de movementX/Y; se descartan. */
const MAX_MOUSE_DELTA = 300;

/** Teclado y ratón. Usa `code` (posición física), así WASD funciona en cualquier teclado. */
export class PlayerInput {
  yaw: number;
  pitch: number;
  /** Quien recibe el ratón en vez de la vista: px a la derecha y hacia uno. */
  lever: ((right: number, back: number) => void) | null = null;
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
    const axis = (positive: [ActionId, string], negative: [ActionId, string]) =>
      Number(this.isDown(...positive)) - Number(this.isDown(...negative));
    return {
      forward: axis(['forward', 'ArrowUp'], ['back', 'ArrowDown']),
      strafe: axis(['right', 'ArrowRight'], ['left', 'ArrowLeft']),
      jump: this.isDown('jump'),
      sprint: this.isDown('sprint'),
      dive: this.isDown('dive'),
      rockets: this.isDown('rockets'),
      climb: axis(['rise', ''], ['sink', '']),
      turn: axis(['turnRight', ''], ['turnLeft', '']),
      yaw: this.yaw,
    };
  }

  /** De -1 a 1: pedales de un avión, a la derecha. */
  get rudder(): number {
    return Number(this.isDown('rudderRight')) - Number(this.isDown('rudderLeft'));
  }

  /** Mientras se pulsa, el ratón solo mueve la vista. */
  get isLooking(): boolean {
    return this.isDown('look');
  }

  dispose(): void {
    this.listeners.abort();
  }

  /** Con su tecla, o con otra que siempre vale. */
  private isDown(action: ActionId, also = ''): boolean {
    return this.pressed.has(codeFor(action)) || this.pressed.has(also);
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    if (!this.enabled) return;
    const ours = event.code.startsWith('Arrow') || actionIds.some((id) => isKey(event, id));
    if (ours && !event.ctrlKey && !event.metaKey) event.preventDefault();
    this.pressed.add(event.code);
  };

  private readonly onMouseMove = ({ movementX, movementY }: MouseEvent) => {
    if (!this.enabled) return;
    if (Math.abs(movementX) > MAX_MOUSE_DELTA || Math.abs(movementY) > MAX_MOUSE_DELTA) return;
    const { mouseSensitivity, invertY } = useSettingsStore.getState();
    if (this.lever && !this.isLooking) {
      const reach = STICK_REACH * mouseSensitivity;
      return this.lever(movementX * reach, movementY * reach * (invertY ? -1 : 1));
    }
    // Acercada, la vista gira menos: se apunta igual de bien.
    const turn = (SENSITIVITY * mouseSensitivity) / useSessionStore.getState().zoom;
    this.yaw -= movementX * turn;
    this.pitch = clamp(this.pitch - movementY * turn * (invertY ? -1 : 1), -MAX_PITCH, MAX_PITCH);
  };
}
