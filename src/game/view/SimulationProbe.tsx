import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { refuel } from '@/state/refuel';
import { getSelected } from '@/state/editorStore';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { isMotor } from '@/entities/registry';
import { linkedPieces } from '@/entities/connections';
import type { RopeReading } from '@/systems/mechanics/RopeSolver';

const INTERVAL = 0.1;

/** Publica para la interfaz el tiempo y el movimiento, sin volver a renderizarla cada frame. */
export function SimulationProbe({ runtime }: { runtime: GameRuntime }) {
  const wait = useRef(0);
  useFrame((_, delta) => {
    const { repairing } = useSimulationStore.getState();
    if (repairing) {
      runtime.repair(repairing);
      useSimulationStore.setState({ repairing: null });
    }
    const { refueling } = useSimulationStore.getState();
    if (refueling) {
      const entity = useWorldStore.getState().world.entities[refueling];
      if (entity) refuel(runtime, entity);
      useSimulationStore.setState({ refueling: null });
    }
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const selected = getSelected();
    const id = selected.length === 1 ? selected[0]!.id : null;
    // Se ve también con todo detenido.
    const tank = selected.length === 1 ? runtime.fuelOf(selected[0]!) : null;
    const shown = useSimulationStore.getState().fuel;
    if (tank?.litres !== shown?.litres || tank?.capacity !== shown?.capacity) {
      useSimulationStore.setState({ fuel: tank && { ...tank } });
    }
    const pose = id && runtime.isActive(id) ? runtime.poseOf(id) : null;
    if (runtime.phase === 'stopped' && !pose && !useSimulationStore.getState().motion) return;
    const ropes: Record<string, RopeReading> = {};
    for (const link of id ? Object.values(useWorldStore.getState().world.connections) : []) {
      if (link.kind !== 'rope' || !linkedPieces(link).includes(id!)) continue;
      const reading = runtime.ropeReading(link);
      if (reading) ropes[link.id] = reading;
    }
    useSimulationStore.setState({
      ropes,
      elapsed: runtime.elapsed,
      reading: id ? runtime.readingOf(id) : null,
      fluid: id ? runtime.fluidOf(id) : null,
      lift: id ? runtime.liftOf(id) : null,
      engine: id ? runtime.engineOf(id) : null,
      mixture: (pose && runtime.mixtureOf(selected[0]!)?.reading) || null,
      shaft: pose && isMotor(selected[0]!) ? runtime.outputSpin(selected[0]!.id) : null,
      motion: id && pose ? { position: pose.position, ...runtime.motionOf(id) } : null,
    });
  });
  return null;
}
