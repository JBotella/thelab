import { create } from 'zustand';
import type { Vec3 } from '@/core/math';
import type { SimulationPhase } from '@/engine/simulation/phase';

interface SimulationState {
  phase: SimulationPhase;
  /** Aumenta con cada reinicio: es la señal para que la partida vuelva al principio. */
  run: number;
  /** Segundos simulados. Lo publica el visor varias veces por segundo, como `motion`. */
  elapsed: number;
  /** Movimiento de la pieza seleccionada, si es una sola y obedece a la física. */
  motion: { readonly position: Vec3; readonly speed: number; readonly spin: number } | null;
}

/** No se guarda con el laboratorio: al abrirlo siempre está detenido. */
export const useSimulationStore = create<SimulationState>()(() => ({
  phase: 'stopped',
  run: 0,
  elapsed: 0,
  motion: null,
}));

export const isStopped = () => useSimulationStore.getState().phase === 'stopped';
