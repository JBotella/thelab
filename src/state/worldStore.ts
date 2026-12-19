import { create } from 'zustand';
import type { WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';

/** Fuente de verdad de lo que ha construido el jugador. Solo datos serializables. */
interface WorldState {
  readonly world: WorldDocument;
}

export const useWorldStore = create<WorldState>()(() => ({ world: createStarterWorld() }));
