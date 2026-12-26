import { useEffect, useRef } from 'react';
import { saveSelection } from '@/state/blueprintStore';
import { copySelection } from '@/state/clipboard';
import {
  closeMenu,
  deleteSelection,
  duplicateSelection,
  requestFrame,
  selectMechanism,
  startCable,
  startPouring,
  toggleAnchored,
  toggleRunning,
  toggleSwitch,
  isSwitch,
} from '@/state/editorActions';
import { useEditorStore, useSelected, useSelectionRunning } from '@/state/editorStore';
import { useKeyNames } from '@/state/keys';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { getPart } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { controlOf } from '@/systems/electricity/terminals';
import { switchVerb } from '../switchVerb';
import { canRun, isGlass, mechanismOf } from '@/systems/mechanics/mechanisms';

interface MenuItem {
  readonly label: string;
  readonly keys?: string;
  readonly disabled?: boolean;
  readonly run: () => void;
}

/** Lo que hace una pieza según lo que es: solo se ofrece lo que tiene sentido con ella. */
function ownItems(
  entity: EntityRecord,
  world: WorldDocument,
  { running, stopped, cable }: { running: boolean; stopped: boolean; cable: string },
): MenuItem[] {
  const part = getPart(entity.type);
  const mechanism = mechanismOf(entity.id, world);
  const runs = mechanism !== undefined && canRun(mechanism);
  const items: MenuItem[] = [];
  if (runs || running) {
    const stop = runs ? 'Parar mecanismo' : 'Dejar como al principio';
    items.push({
      label: running ? stop : 'Poner en marcha',
      run: () => toggleRunning(entity.id),
    });
  }
  const { control } = part;
  if (control && isSwitch(control) && !control.momentary) {
    const isOn = controlOf(world, entity) === control.max;
    items.push({ label: switchVerb(control, isOn), run: () => toggleSwitch(entity.id) });
  }
  if (isGlass(entity)) {
    items.push({ label: 'Verter en…', disabled: !stopped, run: startPouring });
  }
  if (part.fuel) {
    const run = () => useSimulationStore.setState({ refueling: entity.id });
    items.push({ label: part.engine ? 'Repostar' : 'Llenar de gasolina', run });
  }
  const line = part.fuel
    ? 'una manguera'
    : part.hydraulic?.(entity.params).mouths.length
      ? 'una tubería'
      : part.rotor?.(entity.params).kind === 'pulley'
        ? 'una correa'
        : part.electrical && 'cables';
  if (line) {
    items.push({ label: `Conectar con ${line}`, keys: cable, disabled: !stopped, run: startCable });
  }
  return items;
}

/** Menú del botón derecho sobre una pieza. */
export function ContextMenu() {
  const menu = useEditorStore((state) => state.menu);
  const [first, ...rest] = useSelected();
  const running = useSelectionRunning();
  const stopped = useSimulationStore((state) => state.phase === 'stopped');
  const world = useWorldStore((state) => state.world);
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
    ...ownItems(first, world, { running, stopped, cable: keyOf('cable') }),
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
        top: `min(${menu.y}px, 100vh - ${items.length * 2.3 + 2}rem)`,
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
