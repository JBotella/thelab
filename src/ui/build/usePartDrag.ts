import { useRef, type MouseEvent, type PointerEvent } from 'react';
import { startPartDrag, stopPlacing, togglePlacing } from '@/state/editorActions';
import { useEditorStore } from '@/state/editorStore';

/** Píxeles de movimiento a partir de los cuales pulsar se convierte en arrastrar. */
const THRESHOLD = 6;

/**
 * Un clic elige el componente, o la construcción, y el siguiente clic en el visor lo coloca; arrastrarlo lo coloca
 * al soltar. Soltarlo en el visor o en un hueco de la hotbar lo resuelven ellos.
 */
export function usePartDrag(key: string | null) {
  const dragged = useRef(false);

  const onPointerDown = (event: PointerEvent) => {
    dragged.current = false;
    if (event.button !== 0 || !key) return;
    const { clientX, clientY } = event;
    const listeners = new AbortController();
    const { signal } = listeners;
    window.addEventListener(
      'pointermove',
      (move) => {
        if (dragged.current) return;
        if (Math.hypot(move.clientX - clientX, move.clientY - clientY) < THRESHOLD) return;
        dragged.current = true;
        startPartDrag(key);
      },
      { signal },
    );
    const finish = () => {
      listeners.abort();
      // Nadie lo ha recogido: se soltó fuera del visor.
      if (useEditorStore.getState().dragging) stopPlacing();
    };
    window.addEventListener('pointerup', finish, { signal });
    window.addEventListener('pointercancel', finish, { signal });
  };

  const onClick = (event: MouseEvent) => {
    // El navegador también emite un clic si el arrastre termina donde empezó.
    if (!key || (dragged.current && event.detail > 0)) return;
    togglePlacing(key);
  };
  return { onPointerDown, onClick };
}
