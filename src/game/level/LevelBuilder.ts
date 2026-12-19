import { IDENTITY, quatFromEuler, type Vec3 } from '@/core/math';
import type { PlacedShape, Shape } from '@/core/shapes';
import type { MaterialId } from '@/materials/catalog';
import type { LevelPiece } from './types';

export interface PieceOptions {
  /** Euler XYZ en radianes. */
  rotation?: Vec3;
  solid?: boolean;
}

/** Agrupa las formas por material para que el escenario cueste pocas draw calls. */
export class LevelBuilder {
  private readonly groups = new Map<string, LevelPiece & { shapes: PlacedShape[] }>();

  /** Caja definida por su centro y sus dimensiones. */
  box(
    material: MaterialId,
    position: Vec3,
    [width, height, depth]: Vec3,
    options: PieceOptions = {},
  ) {
    this.add(material, { kind: 'box', width, height, depth }, position, options);
  }

  cylinder(
    material: MaterialId,
    position: Vec3,
    radius: number,
    height: number,
    options: PieceOptions = {},
  ) {
    this.add(material, { kind: 'cylinder', radius, height }, position, options);
  }

  build(): LevelPiece[] {
    return [...this.groups.values()];
  }

  private add(
    materialId: MaterialId,
    shape: Shape,
    position: Vec3,
    { rotation, solid = true }: PieceOptions,
  ) {
    const key = `${materialId}:${solid}`;
    let group = this.groups.get(key);
    if (!group) this.groups.set(key, (group = { materialId, solid, shapes: [] }));
    group.shapes.push({
      shape,
      position,
      rotation: rotation ? quatFromEuler(...rotation) : IDENTITY,
    });
  }
}
