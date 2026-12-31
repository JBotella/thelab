import { create } from 'zustand';
import { REPLAY_SPEEDS } from '@/game/runtime/Replay';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from './sessionStore';

/** Lo que enseña la barra de la repetición, en s; null si no se está viendo. */
interface ReplayState {
  readonly shown: {
    readonly left: number;
    readonly length: number;
    readonly speed: number;
    readonly isPlaying: boolean;
    readonly isFollowing: boolean;
  } | null;
}
export const useReplay = create<ReplayState>()(() => ({ shown: null }));

/** s que se ven de entrada, y los que hacen falta para que haya algo que ver. */
const OPENS = 8;
const LEAST = 1;

export function openReplay({ replay }: GameRuntime): void {
  if (replay.length < LEAST)
    return useSessionStore.setState({ notice: 'Todavía no hay nada que repetir.' });
  replay.open(OPENS);
  useSessionStore.setState({ zoom: 1, mapOpen: false, notice: null });
}

export function closeReplay({ replay }: GameRuntime): void {
  replay.close();
  useReplay.setState({ shown: null });
}

/** La para, o sigue; al final, vuelve a empezar. */
export function playReplay({ replay }: GameRuntime): void {
  if (replay.left <= 0) replay.open(OPENS);
  else replay.isPlaying = !replay.isPlaying;
}

/** Más deprisa o más despacio. */
export function paceReplay({ replay }: GameRuntime, change: 1 | -1): void {
  const now = REPLAY_SPEEDS.findIndex((speed) => speed === replay.speed);
  replay.speed = REPLAY_SPEEDS[now + change] ?? replay.speed;
}
