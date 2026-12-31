import {
  useEffect,
  useRef,
  type KeyboardEvent as KeyPress,
  type PointerEvent,
  type SyntheticEvent,
} from 'react';
import { isTyping } from '@/game/input/isTyping';
import { useCalculator, type CalculatorTab } from '@/state/calculatorStore';
import { isKey, useKeyNames } from '@/state/keys';
import { isExploring, toggleCalculator, useSessionStore } from '@/state/sessionStore';
import { Constants } from './Constants';
import { Converter } from './Converter';
import { Sums } from './Sums';
import './calculator.css';

const TABS: readonly { tab: CalculatorTab; name: string }[] = [
  { tab: 'sums', name: 'Calculadora' },
  { tab: 'units', name: 'Conversor' },
  { tab: 'constants', name: 'Constantes' },
];
const CONTENT = { sums: Sums, units: Converter, constants: Constants } as const;
/** Lo que se hace en la ventana no llega al juego. */
const quiet = (event: SyntheticEvent) => event.stopPropagation();
/** px de la cabecera que no pueden salirse de la ventana. */
const GRIP = 80;

function Window() {
  const tab = useCalculator((state) => state.tab);
  const place = useCalculator((state) => state.place);
  const exploring = useSessionStore(isExploring);
  const keyOf = useKeyNames();
  const root = useRef<HTMLElement>(null);
  const grab = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const element = root.current!;
    // Lo que se pulsa fuera, a pie, es para seguir jugando.
    const onOutside = ({ target }: globalThis.PointerEvent) => {
      if (isExploring(useSessionStore.getState()) && !element.contains(target as Node))
        toggleCalculator();
    };
    window.addEventListener('pointerdown', onOutside);
    return () => window.removeEventListener('pointerdown', onOutside);
  }, []);

  const onKeyDown = (event: KeyPress) => {
    event.stopPropagation();
    if (event.key !== 'Escape') return;
    event.preventDefault();
    toggleCalculator();
  };
  const hold = (event: PointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('button')) return;
    const { left, top } = root.current!.getBoundingClientRect();
    grab.current = { x: event.clientX - left, y: event.clientY - top };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const drag = ({ clientX, clientY }: PointerEvent) => {
    if (!grab.current) return;
    const x = Math.min(Math.max(clientX - grab.current.x, 0), window.innerWidth - GRIP);
    const y = Math.min(Math.max(clientY - grab.current.y, 0), window.innerHeight - GRIP);
    useCalculator.setState({ place: { x, y } });
  };
  const Content = CONTENT[tab];
  // Guardado en una ventana más grande, podría quedar fuera de esta.
  const at = place && {
    left: `min(${place.x}px, 100vw - ${GRIP}px)`,
    top: `min(${place.y}px, 100vh - ${GRIP}px)`,
  };
  return (
    <section
      ref={root}
      className="panel calculator"
      aria-label="Calculadora"
      style={at ?? undefined}
      // Así, al pulsar en un hueco, las teclas siguen siendo suyas.
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onKeyUp={quiet}
      onMouseDown={quiet}
      onMouseUp={quiet}
      onWheel={quiet}
    >
      <header
        onPointerDown={hold}
        onPointerMove={drag}
        onPointerUp={() => (grab.current = null)}
        onPointerCancel={() => (grab.current = null)}
      >
        <nav>
          {TABS.map((item) => (
            <button
              key={item.tab}
              type="button"
              aria-pressed={tab === item.tab}
              onClick={() => useCalculator.setState({ tab: item.tab })}
            >
              {item.name}
            </button>
          ))}
        </nav>
        <button
          type="button"
          className="calculator__close"
          aria-label="Cerrar"
          title={`Cerrar (Esc${exploring ? '' : ` o ${keyOf('calculator')}`})`}
          onClick={toggleCalculator}
        >
          ×
        </button>
      </header>
      <Content />
    </section>
  );
}

/** Calculadora científica con conversor de unidades, a mano en cualquier sitio. */
export function Calculator() {
  const shown = useSessionStore(({ active, calculating }) => active && calculating);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event) || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (!isKey(event, 'calculator') || !useSessionStore.getState().active) return;
      // Que la letra no se escriba en la casilla que se abre.
      event.preventDefault();
      toggleCalculator();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  return shown ? <Window /> : null;
}
