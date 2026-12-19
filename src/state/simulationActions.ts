import type { Vec3 } from '@/core/math';
import { endDrag, setGravity, stopPlacing, warnLooseGears } from './editorActions';
import { isStopped, useSimulationStore } from './simulationStore';
import { useWorldStore } from './worldStore';

const { getState, setState } = useSimulationStore;

export function play(): void {
  if (isStopped()) {
    // Cierra lo que hubiera a medias: durante la simulación no se edita.
    endDrag();
    stopPlacing();
    warnLooseGears(Object.values(useWorldStore.getState().world.entities));
    setState({ elapsed: 0 });
  }
  setState({ phase: 'running' });
}

export function togglePlay(): void {
  if (getState().phase === 'running') setState({ phase: 'paused' });
  else play();
}

export const stop = () => setState({ phase: 'stopped', elapsed: 0, motion: null });

/** Vuelve al principio y sigue como estuviera: en marcha o en pausa. */
export function reset(): void {
  if (!isStopped()) setState(({ run }) => ({ run: run + 1, elapsed: 0 }));
}

export const GRAVITIES = [
  { name: 'Tierra', value: 9.81 },
  { name: 'Luna', value: 1.62 },
  { name: 'Marte', value: 3.72 },
  { name: 'Júpiter', value: 24.79 },
  { name: 'Sin gravedad', value: 0 },
] as const;

export const chooseGravity = (value: number) => setGravity([0, -value, 0] satisfies Vec3);
