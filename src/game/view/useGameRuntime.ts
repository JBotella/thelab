import { useEffect, useState } from 'react';
import type { Level } from '@/game/level/types';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { GameRuntime } from '@/game/runtime/GameRuntime';

/** Ata la vida del runtime (memoria WASM) a la del componente y lo mantiene al día. */
export function useGameRuntime(level: Level): GameRuntime | null {
  const [runtime, setRuntime] = useState<GameRuntime | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let cancelled = false;
    let cleanup = () => {};
    GameRuntime.create(level, useWorldStore.getState().world).then((created) => {
      if (cancelled) return created.dispose();
      const unsubscribe = useWorldStore.subscribe(({ world }, previous) => {
        created.syncEntities(world.entities);
        if (world.simulation !== previous.world.simulation) {
          created.setGravity(world.simulation.gravity);
        }
        // Se ha abierto otro laboratorio.
        if (world.id !== previous.world.id) created.player.respawn();
      });
      const unsubscribeSimulation = useSimulationStore.subscribe(({ phase, run }, previous) => {
        created.setPhase(phase);
        if (run !== previous.run) created.restart();
      });
      cleanup = () => {
        unsubscribe();
        unsubscribeSimulation();
        created.dispose();
      };
      // Cubre los cambios ocurridos mientras cargaba el WASM.
      const { entities, simulation } = useWorldStore.getState().world;
      created.syncEntities(entities);
      created.setGravity(simulation.gravity);
      created.setPhase(useSimulationStore.getState().phase);
      setRuntime(created);
    }, setError);
    return () => {
      cancelled = true;
      setRuntime(null);
      cleanup();
    };
  }, [level]);

  // Relanzado durante el render para que lo recoja el ErrorBoundary.
  if (error) throw error;
  return runtime;
}
