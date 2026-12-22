import type { ActionId } from '@/core/keys';
import { isKey } from '@/state/keys';
import { isTyping } from './isTyping';

type Direction = readonly [right: number, up: number, back: number];

const MOVES: Readonly<Partial<Record<ActionId, Direction>>> = {
  forward: [0, 0, -1],
  back: [0, 0, 1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  up: [0, 1, 0],
  down: [0, -1, 0],
};
const ARROWS: Readonly<Record<string, Direction>> = {
  ArrowUp: [0, 0, -1],
  ArrowDown: [0, 0, 1],
  ArrowLeft: [-1, 0, 0],
  ArrowRight: [1, 0, 0],
};

function directionOf(event: KeyboardEvent): Direction | undefined {
  const action = (Object.keys(MOVES) as ActionId[]).find((id) => isKey(event, id));
  return action ? MOVES[action] : ARROWS[event.code];
}

const MIDDLE_BUTTON = 1;
const RIGHT_BUTTON = 2;
/** Bits de `PointerEvent.buttons`. */
const LEFT_HELD = 1;
const RIGHT_HELD = 2;
const MIDDLE_HELD = 4;
const DOUBLE_CLICK_MS = 350;

type Gesture = 'orbit' | 'pan' | 'look';

/** Lo que depende de qué hay bajo el ratón. */
interface PointHandlers {
  /** Empieza a orbitar o desplazar: lo señalado será el centro del movimiento. */
  onGrab: (event: PointerEvent) => void;
  /** Doble clic con la rueda: centrar la vista ahí. */
  onCenter: (event: PointerEvent) => void;
  /** Rueda: pasos hacia lo señalado; negativos para alejarse. */
  onZoom: (event: WheelEvent, steps: number) => void;
}

/**
 * Cámara con el ratón de SketchUp: la rueda pulsada orbita, con Mayús o el botón izquierdo
 * desplaza, y girada acerca. Además, el botón derecho mira alrededor y las teclas vuelan.
 */
export class BuildCameraInput {
  fast = false;
  private readonly pressed = new Map<string, Direction>();
  private moved: Record<Gesture, { x: number; y: number }> = noMovement();
  private lastMiddle = -Infinity;
  private readonly listeners = new AbortController();

  constructor(surface: HTMLElement, handlers: PointHandlers) {
    const { signal } = this.listeners;
    window.addEventListener('keydown', this.onKeyDown, { signal });
    window.addEventListener('keyup', this.onKeyUp, { signal });
    window.addEventListener('blur', () => this.pressed.clear(), { signal });
    surface.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
    surface.addEventListener('pointermove', this.onPointerMove, { signal });
    surface.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        handlers.onZoom(event, -Math.sign(event.deltaY));
      },
      { signal, passive: false },
    );
    surface.addEventListener(
      'pointerdown',
      (event) => {
        if (event.button !== RIGHT_BUTTON && event.button !== MIDDLE_BUTTON) return;
        event.preventDefault();
        surface.setPointerCapture(event.pointerId);
        if (event.button === RIGHT_BUTTON) return;
        const isDouble = event.timeStamp - this.lastMiddle < DOUBLE_CLICK_MS;
        this.lastMiddle = isDouble ? -Infinity : event.timeStamp;
        if (isDouble) handlers.onCenter(event);
        handlers.onGrab(event);
      },
      { signal },
    );
  }

  /** Dirección de vuelo en ejes de la cámara: derecha, arriba y atrás. */
  readMove(): [number, number, number] {
    const move: [number, number, number] = [0, 0, 0];
    for (const [right, up, back] of this.pressed.values()) {
      move[0] += right;
      move[1] += up;
      move[2] += back;
    }
    return move;
  }

  /** Entrega lo arrastrado desde la última lectura, en píxeles. */
  consume(): Record<Gesture, { x: number; y: number }> {
    const { moved } = this;
    this.moved = noMovement();
    return moved;
  }

  dispose(): void {
    this.listeners.abort();
  }

  private readonly onKeyDown = (event: KeyboardEvent) => {
    this.fast = event.shiftKey;
    // Ctrl+D duplica y Ctrl+Z deshace: no deben mover la cámara.
    if (event.ctrlKey || event.metaKey || isTyping(event)) return;
    const direction = directionOf(event);
    if (!direction) return;
    event.preventDefault();
    this.pressed.set(event.code, direction);
  };

  private readonly onKeyUp = (event: KeyboardEvent) => {
    this.fast = event.shiftKey;
    this.pressed.delete(event.code);
  };

  private readonly onPointerMove = ({ movementX, movementY, buttons, shiftKey }: PointerEvent) => {
    let gesture: Gesture;
    if (buttons & MIDDLE_HELD) gesture = shiftKey || buttons & LEFT_HELD ? 'pan' : 'orbit';
    else if (buttons & RIGHT_HELD) gesture = 'look';
    else return;
    this.moved[gesture].x += movementX;
    this.moved[gesture].y += movementY;
  };
}

const noMovement = () => ({
  orbit: { x: 0, y: 0 },
  pan: { x: 0, y: 0 },
  look: { x: 0, y: 0 },
});
