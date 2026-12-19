import { useEffect, useMemo, useRef } from 'react';
import { useSessionStore } from '@/state/sessionStore';

/** Milisegundos parado sobre un componente para enseñar su ficha: recorrer la lista no la abre. */
const PAUSE = 350;

/** Enseña la ficha de un componente mientras se señala, con el ratón o con el teclado. */
export function useStudy(type: string) {
  const timer = useRef<number>(undefined);
  const handlers = useMemo(() => {
    const open = () => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => useSessionStore.setState({ studied: type }), PAUSE);
    };
    const close = () => {
      window.clearTimeout(timer.current);
      useSessionStore.setState((state) => (state.studied === type ? { studied: null } : state));
    };
    return {
      onPointerEnter: open,
      onPointerLeave: close,
      onFocus: (event: React.FocusEvent) => event.target.matches(':focus-visible') && open(),
      onBlur: close,
    };
  }, [type]);
  // El botón puede desaparecer mientras se señala, al cambiar de categoría.
  useEffect(() => handlers.onPointerLeave, [handlers]);
  return handlers;
}
