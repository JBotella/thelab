import type { Transform, Vec3 } from '@/core/math';
import type { ApparatusModel } from '@/entities/apparatus';
import type { SimulationRules } from '@/entities/simulation';
import type { EntityId, EntityRecord } from '@/entities/types';
import type { ElectricalReading } from '@/systems/electricity/devices';

/** Algo que se lee en un aparato. */
export interface Quantity {
  /** Única en su aparato; se guarda en el cuaderno. */
  readonly key: string;
  readonly label: string;
  /** null: ahora no puede medirse. */
  readonly value: number | null;
  readonly unit: string;
  /** Cifras significativas que tiene sentido enseñar; 3 si no se dice. */
  readonly digits?: number;
}

/** Una gráfica que dibuja el propio aparato. */
export interface Curve {
  readonly x: string;
  readonly y: string;
  readonly points: readonly (readonly [number, number])[];
}

export interface ApparatusReading {
  /** La primera es la que sale en grande. */
  readonly quantities: readonly Quantity[];
  /** Por qué no mide, o qué está pasando. */
  readonly status?: string;
  readonly curve?: Curve;
}

/** Lo que un rayo encuentra: la pieza (null, el escenario o alguien) y su velocidad en ese punto. */
export interface Crossing {
  readonly id: EntityId | null;
  readonly point: Vec3;
  readonly distance: number;
  readonly velocity: Vec3;
}

/** Lo que un aparato puede saber y hacer en el laboratorio. Lo cumple `GameRuntime`. */
export interface Surroundings {
  readonly rules: SimulationRules;
  readonly entities: readonly EntityRecord[];
  /** La pieza está funcionando: sola, o porque se está simulando. */
  isActive(id: EntityId): boolean;
  poseOf(entity: EntityRecord): Transform;
  controlOf(entity: EntityRecord): number;
  readingOf(id: EntityId): ElectricalReading | null;
  /** N que apoya sobre una pieza lo que la toca, hacia abajo. */
  loadOn(entity: EntityRecord, dt: number): number;
  /** N de la cuerda que más tira de una pieza; null si no lleva ninguna. */
  tensionOn(id: EntityId): number | null;
  cast(from: Vec3, to: Vec3, own: EntityId): Crossing | null;
  /** T en un punto. `own`: la pieza que mide, que no cuenta. */
  fieldAt(point: Vec3, own: EntityId): Vec3;
  /** m de líquido que hay encima de un punto, y sus kg/m³; null si está al aire. */
  depthAt(point: Vec3): { readonly depth: number; readonly density: number } | null;
}

/** Un aparato en funcionamiento. `K` es su clase. */
export abstract class Apparatus<M extends ApparatusModel = ApparatusModel> {
  constructor(
    public entity: EntityRecord,
    public model: M,
  ) {}

  /** Un paso de la simulación. */
  abstract step(dt: number, world: Surroundings, others: readonly Apparatus[]): void;
  abstract get reading(): ApparatusReading;
}

export type ModelOf<K extends ApparatusModel['kind']> = Extract<ApparatusModel, { kind: K }>;
