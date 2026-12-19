import type { Transform, Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import type { MaterialId } from '@/materials/catalog';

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
  readonly schemaVersion: 2;
  readonly id: string;
  readonly name: string;
  readonly simulation: { readonly gravity: Vec3 };
  readonly entities: Readonly<Record<EntityId, EntityRecord>>;
}

export type PartCategory =
  'construction' | 'mechanics' | 'motors' | 'electricity' | 'electronics' | 'fluids' | 'chemistry';

export interface ParamSpec {
  readonly key: string;
  readonly label: string;
  readonly unit: 'm';
  readonly default: number;
  readonly min: number;
  readonly max: number;
  /** Ejes locales (0 = X, 1 = Y, 2 = Z) cuyo gizmo de escala modifica este parámetro. */
  readonly axes: readonly (0 | 1 | 2)[];
  /** Mide medio objeto: la cuadrícula se aplica al diámetro. */
  readonly isRadius: boolean;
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
}
