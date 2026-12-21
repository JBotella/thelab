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

/** Rótulo pintado. Mira hacia +Z antes de girarlo. */
export interface Sign {
  readonly text: string;
  readonly subtitle?: string;
  /** Centro de la cara visible. */
  readonly position: Vec3;
  /** Euler XYZ en radianes. */
  readonly rotation: Vec3;
  readonly width: number;
  readonly height: number;
}

/** Persiana que sube enrollándose. Cerrada, su base está en el suelo. */
export interface RollerDoor {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly height: number;
  readonly thickness: number;
  /** Cajas de mandos: desde ellas también se abre y se cierra. */
  readonly controls: readonly PlacedShape[];
}

/** Tabla periódica colgada en una pared. Mira hacia +Z antes de girarla. */
export interface Board {
  /** Centro de la cara visible. */
  readonly position: Vec3;
  /** Euler XYZ en radianes. */
  readonly rotation: Vec3;
  readonly width: number;
  readonly height: number;
}

/** Escenario fijo. No forma parte del documento que guarda el jugador. */
export interface Level {
  /** Espacios, comunicados entre sí, por los que puede volar la cámara de construcción. */
  readonly cameraZones: readonly Bounds[];
  readonly spawn: { readonly position: Vec3; readonly yaw: number; readonly pitch: number };
  readonly pieces: readonly LevelPiece[];
  readonly signs: readonly Sign[];
  readonly door: RollerDoor;
  /** Espacio sobre las mesas de trabajo: lo que se coloca ahí es pequeño. */
  readonly benches: readonly Bounds[];
  readonly periodicTable: Board;
}
