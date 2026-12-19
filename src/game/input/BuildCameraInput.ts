import { isTyping } from './isTyping';

const MOVE_KEYS: Readonly<Record<string, readonly [right: number, up: number, back: number]>> = {
  KeyW: [0, 0, -1],
  ArrowUp: [0, 0, -1],
  KeyS: [0, 0, 1],
  ArrowDown: [0, 0, 1],
  KeyA: [-1, 0, 0],
  ArrowLeft: [-1, 0, 0],
  KeyD: [1, 0, 0],
  ArrowRight: [1, 0, 0],
  KeyE: [0, 1, 0],
  KeyQ: [0, -1, 0],
};

const MIDDLE_BUTTON = 1;
const RIGHT_BUTTON = 2;

/** Teclas para volar, botón derecho para mirar, central para desplazar y rueda para acercar. */
export class BuildCameraInput {
  fast = false;
  private readonly pressed = new Set<string>();
  private dragButton: number | null = null;
  private look = { x: 0, y: 0 };
  private pan = { x: 0, y: 0 };
  private zoom = 0;
  private readonly listeners = new AbortController();

  constructor(surface: HTMLElement) {
    const { signal } = this.listeners;
    window.addEventListener('keydown', this.onKeyDown, { signal });
    window.addEventListener('keyup', this.onKeyUp, { signal });
    window.addEventListener('blur', () => this.pressed.clear(), { signal });
    surface.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
    surface.addEventListener('wheel', this.onWheel, { signal, passive: false });
    surface.addEventListener('pointermove', this.onPointerMove, { signal });
    surface.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== RIGHT_BUTTON && event.button !== MIDDLE_BUTTON) return;
        event.preventDefault();
        this.dragButton = event.button;
        surface.setPointerCapture(event.pointerId);
      },
      { signal },
    );
    for (const type of ['pointerup', 'pointercancel']) {
      surface.addEventListener(type, () => (this.dragButton = null), { signal });
    }
  }

  /** Dirección de vuelo en ejes de la cámara: derecha, arriba y atrás. */
  readMove(): [number, number, number] {
    const move: [number, number, number] = [0, 0, 0];
    for (const code of this.pressed) {
      const [right, up, back] = MOVE_KEYS[code]!;
      move[0] += right;
      move[1] += up;
      move[2] += back;
    }
    return move;
  }

  /** Entrega lo acumulado desde la última lectura. */
  consume() {
    const { look, pan, zoom } = this;
    this.look = { x: 0, y: 0 };
    this.pan = { x: 0, y: 0 };
    this.zoom = 0;
    return { look, pan, zoom };
  }

  dispose(): void {
    this.listeners.abort();
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    this.fast = event.shiftKey;
    // Ctrl+D duplica y Ctrl+Z deshace: no deben mover la cámara.
    if (event.ctrlKey || event.metaKey || isTyping(event) || !(event.code in MOVE_KEYS)) return;
    event.preventDefault();
    this.pressed.add(event.code);
  };

  private readonly onKeyUp = (event: KeyboardEvent) => {
    this.fast = event.shiftKey;
    this.pressed.delete(event.code);
  };

  private readonly onPointerMove = ({ movementX, movementY }: PointerEvent) => {
    if (this.dragButton === null) return;
    const target = this.dragButton === RIGHT_BUTTON ? this.look : this.pan;
    target.x += movementX;
    target.y += movementY;
  };

  private readonly onWheel = (event: WheelEvent) => {
    event.preventDefault();
    this.zoom += Math.sign(event.deltaY);
  };
}
