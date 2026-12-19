import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import type { MaterialId } from '@/materials/catalog';

export interface LevelPiece {
  readonly materialId: MaterialId;
  /** false: decoración sin collider. */
  readonly solid: boolean;
  readonly shapes: readonly PlacedShape[];
}

/** Escenario fijo. No forma parte del documento que guarda el jugador. */
export interface Level {
  /** Espacio por el que puede volar la cámara de construcción. */
  readonly bounds: Bounds;
  readonly spawn: { readonly position: Vec3; readonly yaw: number; readonly pitch: number };
  readonly pieces: readonly LevelPiece[];
}
