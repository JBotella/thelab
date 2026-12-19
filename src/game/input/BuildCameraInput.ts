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
  private readonly pressed = new Set<string>();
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
    for (const code of this.pressed) {
      const [right, up, back] = MOVE_KEYS[code]!;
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
    if (event.ctrlKey || event.metaKey || isTyping(event) || !(event.code in MOVE_KEYS)) return;
    event.preventDefault();
    this.pressed.add(event.code);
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
