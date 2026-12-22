import { useKeyText } from '@/state/keys';
import { whole } from './typography';

/** Prepara un texto de una ficha o una lección: con las teclas elegidas y sin cifras partidas. */
export function useWording(): (text: string) => string {
  const withKeys = useKeyText();
  return (text) => whole(withKeys(text));
}
