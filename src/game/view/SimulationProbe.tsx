import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { getSelected } from '@/state/editorStore';
import { useSimulationStore } from '@/state/simulationStore';

const INTERVAL = 0.1;

/** Publica para la interfaz el tiempo y el movimiento, sin volver a renderizarla cada frame. */
export function SimulationProbe({ runtime }: { runtime: GameRuntime }) {
  const wait = useRef(0);
  useFrame((_, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL || runtime.phase === 'stopped') return;
    wait.current = 0;
    const selected = getSelected();
    const id = selected.length === 1 ? selected[0]!.id : null;
    const pose = id && runtime.poseOf(id);
    useSimulationStore.setState({
      elapsed: runtime.elapsed,
      motion: pose ? { position: pose.position, speed: runtime.speedOf(id) } : null,
    });
  });
  return null;
}
