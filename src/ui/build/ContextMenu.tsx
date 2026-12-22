import { useEffect, useRef } from 'react';
import { saveSelection } from '@/state/blueprintStore';
import { copySelection } from '@/state/clipboard';
import {
  closeMenu,
  deleteSelection,
  duplicateSelection,
  requestFrame,
  selectMechanism,
  toggleAnchored,
  toggleRunning,
} from '@/state/editorActions';
import { useEditorStore, useSelected, useSelectionRunning } from '@/state/editorStore';
import { useKeyNames } from '@/state/keys';
import { useSimulationStore } from '@/state/simulationStore';

interface MenuItem {
  readonly label: string;
  readonly keys?: string;
  readonly disabled?: boolean;
  readonly run: () => void;
}

/** Menú del botón derecho sobre una pieza. */
export function ContextMenu() {
  const menu = useEditorStore((state) => state.menu);
  const [first, ...rest] = useSelected();
  const running = useSelectionRunning();
  const stopped = useSimulationStore((state) => state.phase === 'stopped');
  const keyOf = useKeyNames();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    ref.current?.querySelector('button')?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) closeMenu();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('wheel', closeMenu);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('wheel', closeMenu);
    };
  }, [menu]);

  if (!menu || !first) return null;
  const locked = !stopped || running;
  const anchored = [first, ...rest].every((entity) => entity.anchored);
  const items: readonly MenuItem[] = [
    { label: running ? 'Parar mecanismo' : 'Poner en marcha', run: () => toggleRunning(first.id) },
    { label: 'Encuadrar', keys: keyOf('frame'), run: requestFrame },
    { label: 'Seleccionar todo el mecanismo', run: () => selectMechanism(first.id) },
    { label: anchored ? 'Soltar' : 'Fijar en su sitio', disabled: locked, run: toggleAnchored },
    { label: 'Copiar', keys: 'Ctrl+C', run: copySelection },
    { label: 'Duplicar', keys: 'Ctrl+D', disabled: locked, run: duplicateSelection },
    { label: 'Guardar construcción', disabled: locked, run: saveSelection },
    { label: 'Eliminar', keys: 'Supr', disabled: locked, run: deleteSelection },
  ];
  return (
    <div
      ref={ref}
      className="panel context-menu"
      role="menu"
      style={{
        left: `min(${menu.x}px, 100vw - 17.5rem)`,
        top: `min(${menu.y}px, 100vh - 20.5rem)`,
      }}
    >
      {items.map(({ label, keys, disabled, run }) => (
        <button
          key={label}
          type="button"
          role="menuitem"
          className="tool"
          disabled={disabled}
          onClick={() => {
            closeMenu();
            run();
          }}
        >
          {label}
          {keys && <kbd>{keys}</kbd>}
        </button>
      ))}
    </div>
  );
}
