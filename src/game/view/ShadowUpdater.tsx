import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { useWorldStore } from '@/state/worldStore';

/**
 * Los mapas de sombras solo se recalculan cuando cambia el mundo: con la escena quieta
 * suponían la mayor parte de las draw calls. Cuando haya piezas en movimiento (hito 4)
 * bastará con pedir la actualización en cada frame mientras la simulación esté en marcha.
 */
export function ShadowUpdater() {
  const get = useThree((state) => state.get);
  useEffect(() => {
    const { shadowMap } = get().gl;
    const refresh = () => {
      shadowMap.needsUpdate = true;
    };
    shadowMap.autoUpdate = false;
    refresh();
    // El store avisa antes de que React actualice las mallas: se espera al siguiente frame.
    return useWorldStore.subscribe(() => requestAnimationFrame(refresh));
  }, [get]);
  return null;
}
