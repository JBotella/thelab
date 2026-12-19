import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { hasPart, listParts } from '@/entities/registry';
import { togglePlacing } from './editorActions';

export const SLOT_COUNT = 9;

interface HotbarState {
  /** Tipo de componente de cada hueco. */
  slots: readonly (string | null)[];
}

const fill = (slots: readonly unknown[]) =>
  Array.from({ length: SLOT_COUNT }, (_, i) => {
    const type = slots[i];
    return typeof type === 'string' && hasPart(type) ? type : null;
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

export function assignSlot(index: number, type: string | null): void {
  useHotbarStore.setState(({ slots }) => ({
    slots: slots.map((old, i) => (i === index ? type : old)),
  }));
}

export function activateSlot(index: number): void {
  const type = useHotbarStore.getState().slots[index];
  if (type) togglePlacing(type);
}
