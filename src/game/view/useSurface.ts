import { useThree } from '@react-three/fiber';

/** Elemento que recibe el ratón en el visor: el mismo que usan los gizmos de Drei. */
export function useSurface(): HTMLElement {
  return useThree((state) => (state.events.connected ?? state.gl.domElement) as HTMLElement);
}
