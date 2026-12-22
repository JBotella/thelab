import { useEffect } from 'react';
import type { ActionId } from '@/core/keys';
import { runKey } from '@/state/keys';
import { isTyping } from '@/game/input/isTyping';
import { copySelection, cutSelection, paste } from '@/state/clipboard';
import * as actions from '@/state/editorActions';
import { activateSlot, SLOT_COUNT } from '@/state/hotbarStore';
import { useEditorStore } from '@/state/editorStore';
import { saveNow } from '@/state/labStore';
import { enterExplore, pause, toggleGuide } from '@/state/sessionStore';

/** Con la tecla que haya elegido el jugador. */
const CHOSEN: Readonly<Partial<Record<ActionId, () => void>>> = {
  select: () => actions.setTool('select'),
  move: () => actions.setTool('move'),
  rotate: () => {
    const { placing, grabbing } = useEditorStore.getState();
    if (placing || grabbing) actions.rotatePlacing();
    else actions.setTool('rotate');
  },
  scale: () => actions.setTool('scale'),
  link: () => actions.setTool('link'),
  cable: actions.startCable,
  frame: actions.requestFrame,
  guide: toggleGuide,
  snap: actions.toggleSnapping,
  magnet: actions.toggleGearMagnet,
  space: actions.toggleSpace,
  mode: enterExplore,
};

const FIXED: Readonly<Record<string, () => void>> = {
  ...Object.fromEntries(
    Array.from({ length: SLOT_COUNT }, (_, i) => [`Digit${i + 1}`, () => activateSlot(i)]),
  ),
  Delete: actions.deleteSelection,
  Backspace: actions.deleteSelection,
  Escape: () => {
    if (!actions.cancel()) pause();
  },
};

const WITH_CTRL: Readonly<Record<string, () => void>> = {
  KeyZ: actions.undo,
  KeyY: actions.redo,
  KeyD: actions.duplicateSelection,
  KeyC: copySelection,
  KeyX: cutSelection,
  KeyV: paste,
  KeyS: () => void saveNow(),
};

/** Atajos del modo construcción; activos mientras esté montado. */
export function useBuildShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // En los paneles, Tab y las letras hacen lo habitual.
      if (isTyping(event) || event.altKey) return;
      const ctrl = event.ctrlKey || event.metaKey;
      const redo = ctrl && event.shiftKey && event.code === 'KeyZ';
      const action = redo ? actions.redo : (ctrl ? WITH_CTRL : FIXED)[event.code];
      if (action) action();
      else if (ctrl || !runKey(event, CHOSEN)) return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
