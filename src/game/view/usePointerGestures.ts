import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import { closeMenu, openMenu, select } from '@/state/editorActions';
import { useEditorStore } from '@/state/editorStore';
import { isStopped } from '@/state/simulationStore';
import type { Aim } from './Aim';
import { BoxSelect } from './BoxSelect';
import { Grab } from './Grab';

/** Píxeles: un movimiento mayor entre pulsar y soltar es un arrastre, no un clic. */
const CLICK_TOLERANCE = 5;
const LEFT_BUTTON = 0;
const RIGHT_BUTTON = 2;

/** Arrastre con el botón izquierdo. */
interface Drag {
  readonly cursor: string;
  move(event: PointerEvent): void;
  /** Una vez por frame. */
  update(): void;
  end(event: PointerEvent): void;
}

const isDrag = (event: MouseEvent, start: MouseEvent) =>
  Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > CLICK_TOLERANCE;

/** Sobre una pieza, la mueve; con Seleccionar y en un sitio vacío, traza un recuadro. */
function startDrag(aim: Aim, pressed: PointerEvent): Drag | null {
  const { tool, placing } = useEditorStore.getState();
  if (placing || (tool !== 'select' && tool !== 'move')) return null;
  const grab = isStopped() ? Grab.start(aim, aim.toScreen(pressed)) : null;
  return grab ?? (tool === 'select' ? new BoxSelect(aim, pressed) : null);
}

/** Reparte el ratón del visor entre clics, arrastres y el menú del botón derecho. */
export function usePointerGestures(
  aim: Aim,
  surface: HTMLElement,
  gizmoGrabbed: RefObject<boolean>,
  onClick: (event: PointerEvent) => void,
): void {
  const onClickRef = useRef(onClick);
  useEffect(() => {
    onClickRef.current = onClick;
  });
  const dragRef = useRef<Drag | null>(null);

  useEffect(() => {
    const listeners = new AbortController();
    const { signal } = listeners;
    let pressed: PointerEvent | null = null;
    let rightPressed: PointerEvent | null = null;

    const release = (event: PointerEvent) => {
      const drag = dragRef.current;
      dragRef.current = null;
      surface.style.cursor = '';
      drag?.end(event);
      return drag !== null;
    };
    const onDown = (event: PointerEvent) => {
      gizmoGrabbed.current = false;
      pressed = event.button === LEFT_BUTTON ? event : null;
      rightPressed = event.button === RIGHT_BUTTON ? event : null;
      closeMenu();
      // Suelta el foco de los paneles para que las teclas vuelvan al juego.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    };
    const onMove = (event: PointerEvent) => {
      aim.track(event);
      if (pressed && !gizmoGrabbed.current && isDrag(event, pressed)) {
        dragRef.current = startDrag(aim, pressed);
        pressed = null;
        if (!dragRef.current) return;
        // Sigue recibiendo el ratón aunque pase por encima de los paneles.
        surface.setPointerCapture(event.pointerId);
        surface.style.cursor = dragRef.current.cursor;
      }
      dragRef.current?.move(event);
    };
    const onUp = (event: PointerEvent) => {
      const start = pressed;
      pressed = null;
      if (release(event)) return;
      const dropping = useEditorStore.getState().dragging;
      const isClick = start && event.button === LEFT_BUTTON && !isDrag(event, start);
      if (!dropping && (!isClick || gizmoGrabbed.current)) return;
      aim.track(event);
      onClickRef.current(event);
    };
    const onContextMenu = (event: MouseEvent) => {
      if (!rightPressed || isDrag(event, rightPressed)) return;
      const { selection, placing } = useEditorStore.getState();
      const target = placing ? null : aim.pick(aim.sight(aim.toScreen(event)))?.target;
      if (!target) return;
      if (!selection.includes(target.id)) select([target.id], 'replace');
      openMenu(event.clientX, event.clientY);
    };

    // En captura: antes que el gizmo, que a continuación puede marcar la pulsación como suya.
    surface.addEventListener('pointerdown', onDown, { signal, capture: true });
    surface.addEventListener('pointermove', onMove, { signal });
    surface.addEventListener('pointerup', onUp, { signal });
    surface.addEventListener('pointercancel', release, { signal });
    surface.addEventListener('pointerleave', () => aim.leave(), { signal });
    surface.addEventListener('contextmenu', onContextMenu, { signal });
    return () => {
      listeners.abort();
      dragRef.current?.end(new PointerEvent('pointercancel'));
      dragRef.current = null;
    };
  }, [surface, aim, gizmoGrabbed]);

  useFrame(() => dragRef.current?.update());
}
