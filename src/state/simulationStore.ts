import { create } from 'zustand';
import type { Vec3 } from '@/core/math';
import type { SimulationPhase } from '@/engine/simulation/phase';
import type { EntityId } from '@/entities/types';
import type { MixtureReading } from '@/systems/chemistry/Mixture';
import type { ElectricalReading } from '@/systems/electricity/devices';
import type { HydraulicReading } from '@/systems/fluids/devices';

interface SimulationState {
  phase: SimulationPhase;
  /** Aumenta con cada reinicio: es la señal para que la partida vuelva al principio. */
  run: number;
  /** Segundos simulados. Lo publica el visor varias veces por segundo, como `motion`. */
  elapsed: number;
  /** Medidas eléctricas de la pieza seleccionada, si está conectada y funcionando. */
  reading: ElectricalReading | null;
  /** Caudal y presión de la pieza seleccionada, si lleva agua. */
  fluid: HydraulicReading | null;
  /** Lo que hay en el recipiente seleccionado. */
  mixture: MixtureReading | null;
  /** Pieza que se ha pedido reparar desde la interfaz; la atiende el visor. */
  repairing: EntityId | null;
  /** Pulsador que se mantiene apretado. */
  pressed: EntityId | null;
  /** Movimiento de la pieza seleccionada, si es una sola y obedece a la física. */
  motion: { readonly position: Vec3; readonly speed: number; readonly spin: number } | null;
}

/** No se guarda con el laboratorio: al abrirlo siempre está detenido. */
export const useSimulationStore = create<SimulationState>()(() => ({
  phase: 'stopped',
  run: 0,
  elapsed: 0,
  reading: null,
  fluid: null,
  mixture: null,
  repairing: null,
  pressed: null,
  motion: null,
}));

export const isStopped = () => useSimulationStore.getState().phase === 'stopped';
