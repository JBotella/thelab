import { useFrame, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';

/**
 * Los mapas de sombras solo se recalculan cuando cambia el mundo o mientras algo se mueve: con
 * la escena quieta suponían la mayor parte de las draw calls.
 */
export function ShadowUpdater({ runtime }: { runtime: GameRuntime }) {
  const get = useThree((state) => state.get);
  useEffect(() => {
    const { shadowMap } = get().gl;
    const refresh = () => {
      shadowMap.needsUpdate = true;
    };
    shadowMap.autoUpdate = false;
    refresh();
    // Los stores avisan antes de que React actualice las mallas: se espera al siguiente frame.
    const schedule = () => requestAnimationFrame(refresh);
    const unsubscribeWorld = useWorldStore.subscribe(schedule);
    const unsubscribeSimulation = useSimulationStore.subscribe((state, previous) => {
      if (state.phase !== previous.phase || state.run !== previous.run) schedule();
    });
    return () => {
      unsubscribeWorld();
      unsubscribeSimulation();
    };
  }, [get]);

  useFrame(({ gl }) => {
    if (runtime.moving) gl.shadowMap.needsUpdate = true;
  });
  return null;
}
