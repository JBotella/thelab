import {
  BoxGeometry,
  type BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Matrix4,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PlacedShape, Shape } from '@/core/shapes';

function scaleUvRange(geometry: BufferGeometry, from: number, to: number, u: number, v: number) {
  const uv = geometry.attributes.uv!;
  for (let i = from; i < to; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
}

/** Crea la malla con UV en metros, para que las texturas no se estiren con el tamaño. */
function createShapeGeometry(shape: Shape): BufferGeometry {
  switch (shape.kind) {
    case 'box': {
      const { width: w, height: h, depth: d } = shape;
      const geometry = new BoxGeometry(w, h, d);
      // BoxGeometry emite 4 vértices por cara en el orden ±X, ±Y, ±Z.
      scaleUvRange(geometry, 0, 8, d, h);
      scaleUvRange(geometry, 8, 16, w, d);
      scaleUvRange(geometry, 16, 24, w, h);
      return geometry;
    }
    case 'sphere': {
      const geometry = new SphereGeometry(shape.radius, 40, 24);
      const around = 2 * Math.PI * shape.radius;
      scaleUvRange(geometry, 0, geometry.attributes.uv!.count, around, around / 2);
      return geometry;
    }
    case 'cylinder':
    case 'cone': {
      const geometry =
        shape.kind === 'cylinder'
          ? new CylinderGeometry(shape.radius, shape.radius, shape.height, 36)
          : new ConeGeometry(shape.radius, shape.height, 36);
      const around = 2 * Math.PI * shape.radius;
      scaleUvRange(geometry, 0, geometry.attributes.uv!.count, around, shape.height);
      return geometry;
    }
  }
}

/** Funde varias formas en una sola geometría (una única draw call). */
export function buildGeometry(shapes: readonly PlacedShape[]): BufferGeometry {
  const matrix = new Matrix4();
  const unit = new Vector3(1, 1, 1);
  const pieces = shapes.map(({ shape, position, rotation }) =>
    createShapeGeometry(shape).applyMatrix4(
      matrix.compose(new Vector3(...position), new Quaternion(...rotation), unit),
    ),
  );
  if (pieces.length === 1) return pieces[0]!;
  const merged = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  return merged;
}
