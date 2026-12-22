import {
  BoxGeometry,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Matrix4,
  Quaternion,
  RingGeometry,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { gearOutline, type GearSize } from '@/core/gear';
import { faceAt, type LensSize } from '@/core/lens';
import { oriented, span, triangulate, type Outline, type Point2 } from '@/core/outline';
import type { PlacedShape, Shape } from '@/core/shapes';
import { tubeRings, type ShellRing } from '@/core/shell';

function scaleUvRange(geometry: BufferGeometry, from: number, to: number, u: number, v: number) {
  const uv = geometry.attributes.uv!;
  for (let i = from; i < to; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
}

const SEGMENTS = 36;

/** Vuelve la superficie del revés, para verla desde dentro. */
function flip(geometry: BufferGeometry): BufferGeometry {
  const index = geometry.index!;
  for (let i = 0; i < index.count; i += 3) {
    const first = index.getX(i);
    index.setX(i, index.getX(i + 2));
    index.setX(i + 2, first);
  }
  geometry.attributes.normal!.applyMatrix4(new Matrix4().makeScale(-1, -1, -1));
  return geometry;
}

function mergeAndDispose(pieces: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  return merged;
}

function createShell(rings: readonly ShellRing[]): BufferGeometry {
  const [first, last] = [rings[0]!, rings.at(-1)!];
  const wall = (side: 'inner' | 'outer') => {
    const points = rings.map((ring) => new Vector2(ring[side], ring.y));
    const lathe = new LatheGeometry(points, SEGMENTS);
    const around = 2 * Math.PI * Math.max(...rings.map((ring) => ring[side]));
    scaleUvRange(lathe, 0, lathe.attributes.uv!.count, around, last.y - first.y);
    return lathe;
  };
  const cap = ({ inner, outer, y }: ShellRing, side: 1 | -1) => {
    const ring = new RingGeometry(inner, outer, SEGMENTS);
    scaleUvRange(ring, 0, ring.attributes.uv!.count, outer * 2, outer * 2);
    return ring.rotateX((-side * Math.PI) / 2).translate(0, y, 0);
  };
  return mergeAndDispose([wall('outer'), flip(wall('inner')), cap(last, 1), cap(first, -1)]);
}

function createLens(lens: LensSize): BufferGeometry {
  const STEPS = 16;
  const face = Array.from({ length: STEPS + 1 }, (_, i) => {
    const r = (i / STEPS) * lens.radius;
    return new Vector2(r, faceAt(lens, r));
  });
  // LatheGeometry mira hacia fuera si el contorno va de abajo arriba.
  const top = [...face].reverse();
  const bottom = face.map(({ x, y }) => new Vector2(x, -y));
  const rim = [bottom.at(-1)!, top[0]!];
  return mergeAndDispose([bottom, rim, top].map((points) => new LatheGeometry(points, SEGMENTS)));
}

function createPrism(side: number, height: number): BufferGeometry {
  const round = new CylinderGeometry(side / Math.sqrt(3), side / Math.sqrt(3), height, 3);
  const flat = round.toNonIndexed();
  round.dispose();
  flat.setIndex(Array.from({ length: flat.attributes.position!.count }, (_, i) => i));
  flat.computeVertexNormals();
  return flat;
}

function createWedge(width: number, height: number, depth: number): BufferGeometry {
  const [x, y, z] = [width / 2, height / 2, depth / 2];
  const slope = Math.hypot(height, depth);
  // Cada cara tiene sus propios vértices, para que las aristas sean vivas: x, y, z, u, v.
  const faces = [
    [-x, -y, z, 0, 0, -x, -y, -z, 0, depth, x, -y, -z, width, depth, x, -y, z, width, 0],
    [x, -y, -z, 0, 0, -x, -y, -z, width, 0, -x, y, -z, width, height, x, y, -z, 0, height],
    [-x, -y, z, 0, 0, x, -y, z, width, 0, x, y, -z, width, slope, -x, y, -z, 0, slope],
    [-x, -y, z, depth, 0, -x, y, -z, 0, height, -x, -y, -z, 0, 0],
    [x, -y, z, 0, 0, x, -y, -z, depth, 0, x, y, -z, depth, height],
  ];
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (const face of faces) {
    const first = positions.length / 3;
    for (let i = 0; i < face.length; i += 5) {
      positions.push(...face.slice(i, i + 3));
      uvs.push(...face.slice(i + 3, i + 5));
    }
    index.push(first, first + 1, first + 2);
    if (face.length === 20) index.push(first, first + 2, first + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** El contorno del diente, extruido; si `taper` es menor que 1, se estrecha hacia arriba. */
function createGear(gear: GearSize, height: number, taper: number): BufferGeometry {
  const points = gearOutline(gear).map(
    ({ angle, radius }) => [Math.cos(angle) * radius, -Math.sin(angle) * radius] as const,
  );
  const positions: number[] = [];
  const uvs: number[] = [];
  const top = height / 2;
  const triangle = (...vertices: (readonly [number, number, number, number, number])[]) => {
    for (const [x, y, z, u, v] of vertices) {
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  };
  points.forEach(([x0, z0], i) => {
    const [x1, z1] = points[(i + 1) % points.length]!;
    const [a0, c0, a1, c1] = [x0 * taper, z0 * taper, x1 * taper, z1 * taper];
    // El contorno es visible entero desde el centro: las caras son un abanico de triángulos.
    triangle([0, top, 0, 0, 0], [a0, top, c0, a0, c0], [a1, top, c1, a1, c1]);
    triangle([0, -top, 0, 0, 0], [x1, -top, z1, x1, z1], [x0, -top, z0, x0, z0]);
    const side = Math.hypot(x1 - x0, z1 - z0);
    triangle([x0, -top, z0, 0, 0], [x1, -top, z1, side, 0], [a1, top, c1, side, height]);
    triangle([x0, -top, z0, 0, 0], [a1, top, c1, side, height], [a0, top, c0, 0, height]);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(Array.from({ length: positions.length / 3 }, (_, i) => i));
  geometry.computeVertexNormals();
  return geometry;
}

/** rad: con menos que esto entre dos lados, el canto se ve curvo. */
const SMOOTH = 0.6;
const TURNED_SEGMENTS = 48;

/** Hacia dónde mira cada lado de un contorno en su principio y en su final. */
function edgeNormals(ring: Outline): (readonly [Point2, Point2])[] {
  const count = ring.length;
  const facing = ring.map((a, i): Point2 => {
    const b = ring[(i + 1) % count]!;
    const side = span(a, b);
    return [(b[1] - a[1]) / side, (a[0] - b[0]) / side];
  });
  // La esquina `i`, vista desde el lado `side`: igual desde los dos si apenas se dobla.
  const corner = (i: number, side: number): Point2 => {
    const [one, other] = [facing[(i + count - 1) % count]!, facing[i % count]!];
    const cos = one[0] * other[0] + one[1] * other[1];
    if (cos < Math.cos(SMOOTH)) return facing[side]!;
    const length = Math.sqrt(2 + 2 * cos);
    return [(one[0] + other[0]) / length, (one[1] + other[1]) / length];
  };
  return ring.map((_, i) => [corner(i, i), corner(i + 1, i)]);
}

/** Un contorno de radio y altura, torneado. */
function createRevolution(outline: Outline): BufferGeometry {
  const [positions, normals, uvs]: [number[], number[], number[]] = [[], [], []];
  const ring = oriented(outline);
  const widest = Math.max(...ring.map(([r]) => r));
  const vertex = ([r, y]: Point2, [nr, ny]: Point2, step: number, along: number) => {
    const angle = (step / TURNED_SEGMENTS) * 2 * Math.PI;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    positions.push(cos * r, y, sin * r);
    normals.push(cos * nr, ny, sin * nr);
    uvs.push(angle * widest, along);
  };
  const facing = edgeNormals(ring);
  let along = 0;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]!;
    const [na, nb] = facing[i]!;
    const end = along + span(a, b);
    for (let step = 0; step < TURNED_SEGMENTS; step++) {
      if (b[0] > 1e-9) {
        vertex(a, na, step, along);
        vertex(b, nb, step, end);
        vertex(b, nb, step + 1, end);
      }
      if (a[0] > 1e-9) {
        vertex(a, na, step, along);
        vertex(b, nb, step + 1, end);
        vertex(a, na, step + 1, along);
      }
    }
    along = end;
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(Array.from({ length: positions.length / 3 }, (_, i) => i));
  return geometry;
}

/** Un contorno con agujeros y grosor. */
function createExtrusion({ outline, holes, height }: Extract<Shape, { kind: 'extrusion' }>) {
  const [positions, normals, uvs]: [number[], number[], number[]] = [[], [], []];
  const vertex = (x: number, y: number, z: number, n: readonly number[], u: number, v: number) => {
    positions.push(x, y, z);
    normals.push(...n);
    uvs.push(u, v);
  };
  const top = height / 2;
  for (const [a, b, c] of triangulate(outline, holes)) {
    for (const [x, z] of [a, c, b]) vertex(x, top, z, [0, 1, 0], x, z);
    for (const [x, z] of [a, b, c]) vertex(x, -top, z, [0, -1, 0], x, z);
  }
  for (const ring of [oriented(outline), ...holes.map((hole) => oriented(hole, true))]) {
    const count = ring.length;
    const facing = edgeNormals(ring);
    let along = 0;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % count]!;
      const [na, nb] = facing[i]!.map(([x, z]) => [x, 0, z]) as [number[], number[]];
      const end = along + span(a, b);
      vertex(a[0], -top, a[1], na, along, 0);
      vertex(b[0], top, b[1], nb, end, height);
      vertex(b[0], -top, b[1], nb, end, 0);
      vertex(a[0], -top, a[1], na, along, 0);
      vertex(a[0], top, a[1], na, along, height);
      vertex(b[0], top, b[1], nb, end, height);
      along = end;
    });
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(Array.from({ length: positions.length / 3 }, (_, i) => i));
  return geometry;
}

/** Crea la malla con UV en metros, para que las texturas no se estiren con el tamaño. */
function createShapeGeometry(shape: Shape): BufferGeometry {
  switch (shape.kind) {
    case 'tube':
      return createShell(tubeRings(shape));
    case 'shell':
      return createShell(shape.rings);
    case 'gear':
      return createGear(shape, shape.height, shape.taper ?? 1);
    case 'lens':
      return createLens(shape);
    case 'prism':
      return createPrism(shape.side, shape.height);
    case 'extrusion':
      return createExtrusion(shape);
    case 'revolution':
      return createRevolution(shape.outline);
    case 'wedge':
      return createWedge(shape.width, shape.height, shape.depth);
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
          ? new CylinderGeometry(shape.radius, shape.radius, shape.height, SEGMENTS)
          : new ConeGeometry(shape.radius, shape.height, SEGMENTS);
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
  return pieces.length === 1 ? pieces[0]! : mergeAndDispose(pieces);
}
