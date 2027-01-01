import { add, IDENTITY, quatFromEuler, rotate, type Vec3 } from '@/core/math';
import type { PlacedShape, Shape } from '@/core/shapes';
import type { MaterialId } from '@/materials/catalog';
import type { LevelPiece, Sign, Station, Tree } from './types';
import { zoneAt } from './zones';

export interface PieceOptions {
  /** Euler XYZ en radianes. */
  rotation?: Vec3;
  solid?: boolean;
  /** La herramienta de la que forma parte. */
  tool?: string;
}

export const DECOR: PieceOptions = { solid: false };
export const ALONG_X: PieceOptions = { rotation: [0, 0, Math.PI / 2] };
export const ALONG_Z: PieceOptions = { rotation: [Math.PI / 2, 0, 0] };

/** Agrupa las formas por material para que el escenario cueste pocas draw calls. */
export class LevelBuilder {
  readonly signs: Sign[] = [];
  readonly trees: Tree[] = [];
  readonly stations: Station[] = [];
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

  add(
    materialId: MaterialId,
    shape: Shape,
    position: Vec3,
    { rotation, solid = true, tool }: PieceOptions = {},
  ) {
    const zone = materialId === 'lab-lamp' ? zoneAt(position) : undefined;
    const key = `${materialId}:${solid}:${zone}:${tool}`;
    let group = this.groups.get(key);
    if (!group) this.groups.set(key, (group = { materialId, solid, zone, tool, shapes: [] }));
    group.shapes.push({
      shape,
      position,
      rotation: rotation ? quatFromEuler(...rotation) : IDENTITY,
    });
  }

  /** Rótulo sobre un panel. */
  sign(sign: Sign) {
    const { position, rotation, width, height } = sign;
    const behind = rotate(quatFromEuler(...rotation), [0, 0, -0.04]);
    const panel: Shape = { kind: 'box', width, height, depth: 0.07 };
    this.add('lab-petrol', panel, add(position, behind), { rotation, solid: false });
    this.signs.push(sign);
  }

  build(): LevelPiece[] {
    return [...this.groups.values()];
  }
}
