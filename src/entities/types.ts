import type { Transform, Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import type { GearSize } from '@/core/gear';
import type { MaterialId } from '@/materials/catalog';
import type { ConnectionId, ConnectionRecord } from './connections';

export type EntityId = string;
export type PartParams = Readonly<Record<string, number>>;

/**
 * Instancia de un componente en el mundo. Datos puros y serializables: nunca contiene
 * objetos de Three.js ni de Rapier.
 */
export interface EntityRecord {
  readonly id: EntityId;
  /** Clave en el registro de componentes. */
  readonly type: string;
  readonly name: string;
  /**
   * No hay escala: redimensionar cambia `params` (dimensiones reales), porque una malla
   * escalada dejaría desincronizados el collider, la masa y la inercia.
   */
  readonly transform: Transform;
  readonly params: PartParams;
  readonly materialId: MaterialId;
  /** Sujeta a su sitio: la simulación no la mueve. */
  readonly anchored: boolean;
}

export interface WorldDocument {
  readonly schemaVersion: 3;
  readonly id: string;
  readonly name: string;
  readonly simulation: { readonly gravity: Vec3 };
  readonly entities: Readonly<Record<EntityId, EntityRecord>>;
  readonly connections: Readonly<Record<ConnectionId, ConnectionRecord>>;
  /** Con una de sus piezas aquí, un mecanismo funciona siempre, sin iniciar la simulación. */
  readonly running: readonly EntityId[];
}

export type PartCategory =
  'construction' | 'mechanics' | 'motors' | 'electricity' | 'electronics' | 'fluids' | 'chemistry';

export interface ParamSpec {
  readonly key: string;
  readonly label: string;
  readonly unit: string;
  readonly default: number;
  readonly min: number;
  readonly max: number;
  /** Ejes locales (0 = X, 1 = Y, 2 = Z) cuyo gizmo de escala modifica este parámetro. */
  readonly axes: readonly (0 | 1 | 2)[];
  /** Mide medio objeto: la cuadrícula se aplica al diámetro. */
  readonly isRadius: boolean;
  readonly integer?: boolean;
}

/** Rueda que transmite su giro a otras, por dientes o por correa. Gira alrededor de Y. */
export type Rotor =
  | ({
      readonly kind: 'gear';
      readonly height: number;
      /** Hasta la punta de los dientes. */
      readonly reach: number;
    } & GearSize)
  | { readonly kind: 'pulley'; readonly radius: number; readonly height: number };

/** Lo que un motor aplica a las piezas unidas a su eje. */
export interface Drive {
  /** rad/s */
  readonly speed: number;
  /** N·m */
  readonly torque: number;
}

/** Plantilla de un componente. Añadir una pieza al juego es registrar una de estas. */
export interface PartDefinition {
  readonly type: string;
  readonly name: string;
  /** Otras palabras por las que encontrarlo en la biblioteca. */
  readonly keywords: string;
  readonly category: PartCategory;
  readonly params: readonly ParamSpec[];
  readonly defaultMaterial: MaterialId;
  /** Geometría local a partir de los parámetros. Varias formas = pieza compuesta. */
  readonly shapes: (params: PartParams) => readonly PlacedShape[];

  // --- Mecánica: el eje de estas piezas es siempre su Y local ---
  /** Cómo se une al colocarla sobre algo. Sin esto, solo queda apoyada. */
  readonly mount?: 'weld' | 'hinge';
  /** Eje en el que se centran las piezas que se colocan sobre esta. */
  readonly spindle?: {
    readonly joint: 'weld' | 'hinge';
    /** Altura a la que se apoyan; null si pueden ir en cualquier punto del largo. */
    readonly seat: ((params: PartParams) => number) | null;
  };
  readonly rotor?: (params: PartParams) => Rotor;
  readonly drive?: (params: PartParams) => Drive;
}
