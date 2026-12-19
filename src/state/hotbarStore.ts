import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { hasPart, listParts } from '@/entities/registry';
import { isBlueprintKey } from './blueprintStore';
import { togglePlacing } from './editorActions';
import { findPlaceable } from './placeables';

export const SLOT_COUNT = 9;

interface HotbarState {
  /** Componente o construcción de cada hueco (ver placeables.ts). */
  slots: readonly (string | null)[];
}

const fill = (slots: readonly unknown[]) =>
  Array.from({ length: SLOT_COUNT }, (_, i) => {
    const key = slots[i];
    // Las construcciones aún no se han leído: de las borradas se encarga `activateSlot`.
    const known = typeof key === 'string' && (hasPart(key) || isBlueprintKey(key));
    return known ? key : null;
  });

/** Es una preferencia del jugador, no parte del laboratorio: se recuerda en el navegador. */
export const useHotbarStore = create<HotbarState>()(
  persist((): HotbarState => ({ slots: fill(listParts().map((part) => part.type)) }), {
    name: 'the-lab/hotbar',
    version: 1,
    // Descarta componentes que ya no existan.
    merge: (saved, initial) => {
      const slots = (saved as Partial<HotbarState> | undefined)?.slots;
      return Array.isArray(slots) ? { slots: fill(slots) } : initial;
    },
  }),
);

export function assignSlot(index: number, key: string | null): void {
  useHotbarStore.setState(({ slots }) => ({
    slots: slots.map((old, i) => (i === index ? key : old)),
  }));
}

export function activateSlot(index: number): void {
  const key = useHotbarStore.getState().slots[index];
  if (key && findPlaceable(key)) togglePlacing(key);
}
