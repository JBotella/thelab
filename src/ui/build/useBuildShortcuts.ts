import { useEffect } from 'react';
import { isTyping } from '@/game/input/isTyping';
import { copySelection, cutSelection, paste } from '@/state/clipboard';
import * as actions from '@/state/editorActions';
import { activateSlot, SLOT_COUNT } from '@/state/hotbarStore';
import { useEditorStore } from '@/state/editorStore';
import { saveNow } from '@/state/labStore';
import { enterExplore, pause, toggleGuide } from '@/state/sessionStore';

const PLAIN: Readonly<Record<string, () => void>> = {
  ...Object.fromEntries(
    Array.from({ length: SLOT_COUNT }, (_, i) => [`Digit${i + 1}`, () => activateSlot(i)]),
  ),
  KeyV: () => actions.setTool('select'),
  KeyG: () => actions.setTool('move'),
  KeyR: () => {
    const { placing, grabbing } = useEditorStore.getState();
    if (placing || grabbing) actions.rotatePlacing();
    else actions.setTool('rotate');
  },
  KeyT: () => actions.setTool('scale'),
  KeyU: () => actions.setTool('link'),
  KeyC: actions.startCable,
  KeyF: actions.requestFrame,
  KeyH: toggleGuide,
  KeyX: actions.toggleSnapping,
  KeyM: actions.toggleGearMagnet,
  KeyL: actions.toggleSpace,
  Delete: actions.deleteSelection,
  Backspace: actions.deleteSelection,
  Tab: enterExplore,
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
      const action = redo ? actions.redo : (ctrl ? WITH_CTRL : PLAIN)[event.code];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
