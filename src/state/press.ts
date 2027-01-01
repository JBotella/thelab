import { create } from 'zustand';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { PressRecord } from '@/game/runtime/Press';
import { CRUSHABLES, type Crushable } from '@/systems/materials/crushing';
import { useEditorStore } from './editorStore';
import { useSessionStore } from './sessionStore';

interface PressState {
  readonly isNear: boolean;
  /** Lo que se lee en el panel. */
  readonly one: Crushable;
  readonly record: PressRecord | null;
  /** N ahora mismo. */
  readonly force: number;
  readonly hasMaxed: boolean;
}

export const usePress = create<PressState>()(() => ({
  isNear: false,
  one: CRUSHABLES[0]!,
  record: null,
  force: 0,
  hasMaxed: false,
}));

const say = (notice: string) => useSessionStore.setState({ notice });

/** Baja el plato. Si la pieza ya no da más de sí, pone otra igual. */
export function pressDown(runtime: GameRuntime): void {
  const { crusher: press } = runtime;
  if (press.phase === 'down') return say('Ya está bajando.');
  // Lo que se haya dejado encima de la bancada va primero.
  const left = runtime.onPress;
  const problem = left.length > 0 ? runtime.feedPress(left) : null;
  if (problem) return say(problem);
  if (press.hasMaxed) press.renew();
  press.press();
}

export function raisePress({ crusher: press }: GameRuntime): void {
  press.raise();
}

/** Mete lo que se haya dejado encima o, si no hay nada, lo que esté elegido al construir. */
export function pressMine(runtime: GameRuntime): void {
  const left = runtime.onPress;
  const chosen = left.length > 0 ? left : useEditorStore.getState().selection;
  if (chosen.length === 0)
    return say('Elige una pieza tuya al construir, o déjala en la bancada, y vuelve a pulsar.');
  const problem = runtime.feedPress(chosen);
  say(
    problem ??
      `En la prensa: ${runtime.crusher.specimen.name.toLowerCase()}. Al reiniciar vuelve entera.`,
  );
}

export function nextPiece(runtime: GameRuntime): void {
  const { crusher: press } = runtime;
  runtime.returnPressed();
  const kind = (press.kind + 1) % CRUSHABLES.length;
  press.load(kind);
  say(`En la prensa: ${CRUSHABLES[kind]!.name.toLowerCase()}.`);
}
