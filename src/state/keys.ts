import { assignKey, codeOf, keyName, withKeys, type ActionId } from '@/core/keys';
import { useSettingsStore } from './settingsStore';

/** La tecla que está puesta para una acción. */
export const codeFor = (action: ActionId) => codeOf(action, useSettingsStore.getState().keys);

export const isKey = (event: KeyboardEvent, action: ActionId) => event.code === codeFor(action);

/** Hace lo que corresponda a la tecla pulsada; false si no es ninguna de estas. */
export function runKey(
  event: KeyboardEvent,
  actions: Readonly<Partial<Record<ActionId, () => void>>>,
): boolean {
  const found = (Object.keys(actions) as ActionId[]).find((action) => isKey(event, action));
  if (found) actions[found]!();
  return found !== undefined;
}

export const changeKey = (action: ActionId, code: string) =>
  useSettingsStore.setState(({ keys }) => ({ keys: assignKey(keys, action, code) }));

export const resetKeys = () => useSettingsStore.setState({ keys: {} });

/** Para enseñarla: nombre de la tecla de cada acción. */
export function useKeyNames(): (action: ActionId) => string {
  const keys = useSettingsStore((state) => state.keys);
  return (action) => keyName(codeOf(action, keys));
}

/** Para los textos que nombran teclas. */
export function useKeyText(): (text: string) => string {
  const keys = useSettingsStore((state) => state.keys);
  return (text) => withKeys(text, keys);
}

/** Lo mismo, para un aviso suelto. */
export const keyNameOf = (action: ActionId): string => keyName(codeFor(action));
