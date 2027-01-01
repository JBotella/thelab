import { create } from 'zustand';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { PressRecord } from '@/game/runtime/Press';
import { CRUSHABLES } from '@/systems/materials/crushing';
import { useSessionStore } from './sessionStore';

interface PressState {
  readonly isNear: boolean;
  /** Lo que se lee en el panel. */
  readonly kind: number;
  readonly record: PressRecord | null;
  /** N ahora mismo. */
  readonly force: number;
  readonly hasMaxed: boolean;
}

export const usePress = create<PressState>()(() => ({
  isNear: false,
  kind: 0,
  record: null,
  force: 0,
  hasMaxed: false,
}));

const say = (notice: string) => useSessionStore.setState({ notice });

/** Baja el plato. Si la pieza ya no da más de sí, pone otra igual. */
export function pressDown({ crusher: press }: GameRuntime): void {
  if (press.phase === 'down') return say('Ya está bajando.');
  if (press.hasMaxed) press.renew();
  press.press();
}

export function raisePress({ crusher: press }: GameRuntime): void {
  press.raise();
}

export function nextPiece({ crusher: press }: GameRuntime): void {
  const kind = (press.kind + 1) % CRUSHABLES.length;
  press.load(kind);
  say(`En la prensa: ${CRUSHABLES[kind]!.name.toLowerCase()}.`);
}
