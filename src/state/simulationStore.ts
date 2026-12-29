import type { TurbineReading } from '@/systems/mechanics/Turbine';
import { create } from 'zustand';
import type { Vec3 } from '@/core/math';
import type { SimulationPhase } from '@/engine/simulation/phase';
import type { EntityId } from '@/entities/types';
import type { ConnectionId } from '@/entities/connections';
import type { MeterReading } from '@/systems/thermal/Thermometer';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { AstroReading, TableReading } from '@/systems/astronomy/Orrery';
import type { ApparatusReading } from '@/systems/apparatus';
import type { MixtureReading } from '@/systems/chemistry/Mixture';
import type { ElectricalReading } from '@/systems/electricity/devices';
import type { EngineReading } from '@/systems/engines/CombustionEngine';
import type { HydraulicReading } from '@/systems/fluids/devices';
import { jammedPieces, type Jam } from '@/systems/mechanics/jams';
import type { RopeReading } from '@/systems/mechanics/RopeSolver';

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
  /** N con los que el agua empuja hacia arriba la pieza seleccionada, si la toca. */
  lift: number | null;
  /** El viento y el giro del aerogenerador seleccionado. */
  turbine: TurbineReading | null;
  /** Combustible y potencia del motor de combustión seleccionado. */
  engine: EngineReading | null;
  /** Gasolina de la pieza seleccionada, funcione o no, en L. */
  fuel: { readonly litres: number; readonly capacity: number } | null;
  /** Pieza que se ha pedido llenar de gasolina desde la interfaz; la atiende el visor. */
  refueling: EntityId | null;
  /** Recipiente que se ha pedido volcar en otro al construir; lo atiende el visor. */
  pouring: { readonly from: EntityId; readonly to: EntityId } | null;
  /** Lo que hay en el recipiente seleccionado, se use ya o no. */
  mixture: MixtureReading | null;
  /** Sólido que se ha pedido echar al construir; lo atiende el visor. */
  adding: { readonly id: EntityId; readonly substance: number; readonly grams: number } | null;
  /** El globo seleccionado, y los kg que levanta. */
  balloon: ReturnType<GameRuntime['liftedBy']>;
  /** Adónde llega el láser seleccionado. */
  laser: ReturnType<GameRuntime['laserOf']>;
  /** Cámara del horno seleccionado. */
  furnace: ReturnType<GameRuntime['furnaceOf']>;
  /** Lo que marca el termómetro seleccionado, y el de la mano. */
  meter: MeterReading | null;
  handMeter: MeterReading | null;
  /** Lo que mide el aparato seleccionado. */
  gauge: ApparatusReading | null;
  /** Termómetro cuya gráfica se ha pedido borrar; lo atiende el visor. */
  clearing: EntityId | null;
  /** Órbita del astro seleccionado, y tiempo de la mesa de órbitas; null si no están en marcha. */
  astro: AstroReading | null;
  orrery: TableReading | null;
  /** Tensión de las cuerdas de la pieza seleccionada. */
  ropes: Readonly<Record<ConnectionId, RopeReading>>;
  /** Lo que tiene atascado algún mecanismo. Se conserva al detener, para poder arreglarlo. */
  jams: readonly Jam[];
  /** La pieza seleccionada se ha estropeado. */
  broken: boolean;
  /** Pieza que se ha pedido reparar desde la interfaz; la atiende el visor. */
  repairing: EntityId | null;
  /** Pulsador que se mantiene apretado. */
  pressed: EntityId | null;
  /** rad/s del eje de la pieza seleccionada, si es un motor. */
  shaft: number | null;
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
  lift: null,
  turbine: null,
  engine: null,
  fuel: null,
  refueling: null,
  pouring: null,
  mixture: null,
  adding: null,
  balloon: null,
  laser: null,
  furnace: null,
  meter: null,
  handMeter: null,
  gauge: null,
  clearing: null,
  astro: null,
  orrery: null,
  ropes: {},
  jams: [],
  broken: false,
  repairing: null,
  pressed: null,
  motion: null,
  shaft: null,
}));

export const useIsJammed = (id: EntityId): boolean =>
  useSimulationStore(({ jams }) => jams.some((jam) => jammedPieces(jam).includes(id)));

export const isStopped = () => useSimulationStore.getState().phase === 'stopped';
