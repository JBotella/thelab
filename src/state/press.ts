import { create } from 'zustand';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { PressRecord } from '@/game/runtime/Press';
import { CRUSHABLES, type Crushable } from '@/systems/materials/crushing';
import { commitEntities } from './editorActions';
import { useEditorStore } from './editorStore';
import { useSessionStore } from './sessionStore';

interface PressState {
  readonly isNear: boolean;
  /** Hay algo del jugador en la bancada, sin prensar aún. */
  readonly isWaiting: boolean;
  /** Lo que se lee en el panel. */
  readonly one: Crushable;
  readonly record: PressRecord | null;
  /** N ahora mismo. */
  readonly force: number;
  readonly hasMaxed: boolean;
}

export const usePress = create<PressState>()(() => ({
  isNear: false,
  isWaiting: false,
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
      `En la prensa: ${runtime.crusher.specimen.name.toLowerCase()}. Con QUITAR vuelve a salir, entera.`,
  );
}

/** Saca la pieza del jugador, entera, y la deja al lado: en la bancada la volvería a coger. */
function takeOut(runtime: GameRuntime): boolean {
  if (!runtime.crusher.own) return false;
  const aside = runtime.takeFromPress();
  if (aside.length > 0) commitEntities(aside);
  say(
    aside.length > 0
      ? 'Tu pieza está entera otra vez, en el suelo, al lado de la prensa.'
      : 'Tu pieza está entera otra vez, en el sitio en el que la pusiste.',
  );
  return true;
}
export function takeMine(runtime: GameRuntime): void {
  if (!takeOut(runtime)) say('No hay ninguna pieza tuya en la prensa.');
}

export function nextPiece(runtime: GameRuntime): void {
  const { crusher: press } = runtime;
  if (takeOut(runtime)) return;
  const kind = (press.kind + 1) % CRUSHABLES.length;
  press.load(kind);
  say(`En la prensa: ${CRUSHABLES[kind]!.name.toLowerCase()}.`);
}
