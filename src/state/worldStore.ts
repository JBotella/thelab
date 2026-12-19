import { create } from 'zustand';
import { createHistory, type History } from '@/editor/history';
import { createStarterWorld } from '@/game/level/starterWorld';

/** Fuente de verdad de lo que ha construido el jugador, con su historial. Solo datos. */
export const useWorldStore = create<History>()(() => createHistory(createStarterWorld()));
