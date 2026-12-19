import {
  BufferGeometry,
  Curve,
  DataTexture,
  Float32BufferAttribute,
  RepeatWrapping,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from 'three';

const MAX_BELT_THICKNESS = 0.015;
const ARC_SEGMENTS = 24;
/** Metros entre las marcas de la correa, que dejan ver que se mueve. */
export const BELT_MARK_SPACING = 0.15;

/**
 * Correa abierta alrededor de dos poleas. La primera está en el origen y la segunda a
 * `distance` en +X y `rise` más arriba; ambas giran alrededor de Y. La coordenada `u` avanza una unidad por marca.
 */
export function createBelt(
  radiusA: number,
  radiusB: number,
  distance: number,
  width: number,
  rise = 0,
): BufferGeometry {
  // Ángulo de los puntos de tangencia respecto a la línea entre centros.
  const tangent = Math.acos(Math.max(-1, Math.min(1, (radiusA - radiusB) / distance)));
  const arc = (from: number, to: number, radius: number, x: number, y: number) =>
    Array.from({ length: ARC_SEGMENTS + 1 }, (_, i) => {
      const angle = from + ((to - from) * i) / ARC_SEGMENTS;
      return { normal: [Math.cos(angle), -Math.sin(angle)] as const, radius, x, y };
    });
  const loop = [
    ...arc(tangent, 2 * Math.PI - tangent, radiusA, 0, 0),
    ...arc(-tangent, tangent, radiusB, distance, rise),
  ];

  const thickness = Math.min(MAX_BELT_THICKNESS, radiusA * 0.1);
  const positions: number[] = [];
  const uvs: number[] = [];
  const half = width / 2;
  /** En planta, y a qué altura está el centro de la correa. */
  const point = ({ normal, radius, x, y }: (typeof loop)[number], lift: number) =>
    [x + normal[0] * (radius + lift), normal[1] * (radius + lift), y] as const;
  let travelled = 0;
  loop.forEach((from, i) => {
    const to = loop[(i + 1) % loop.length]!;
    const [a, b] = [point(from, 0), point(to, 0)];
    const [c, d] = [point(from, thickness), point(to, thickness)];
    const start = travelled / BELT_MARK_SPACING;
    travelled += Math.hypot(b[0] - a[0], b[1] - a[1]);
    const end = travelled / BELT_MARK_SPACING;
    const quad = (
      p: readonly [number, number, number],
      q: readonly [number, number, number],
      py: readonly [number, number],
      qy: readonly [number, number],
    ) => {
      const [p0, p1] = [
        [p[0], p[2] + py[0], p[1]],
        [p[0], p[2] + py[1], p[1]],
      ] as const;
      const [q0, q1] = [
        [q[0], q[2] + qy[0], q[1]],
        [q[0], q[2] + qy[1], q[1]],
      ] as const;
      positions.push(...p0, ...q0, ...q1, ...p0, ...q1, ...p1);
      uvs.push(start, 0, end, 0, end, 1, start, 0, end, 1, start, 1);
    };
    quad(c, d, [-half, half], [-half, half]);
    quad(b, a, [-half, half], [-half, half]);
    // Cantos superior e inferior.
    const edge = (side: number, ...corners: readonly (typeof a)[]) =>
      positions.push(...corners.flatMap(([x, z, y]) => [x, y + side, z]));
    edge(half, a, c, d);
    edge(half, a, d, b);
    edge(-half, a, d, c);
    edge(-half, a, b, d);
    uvs.push(start, 0, start, 1, end, 1, start, 0, end, 1, end, 0);
    uvs.push(start, 0, end, 1, start, 1, start, 0, end, 0, end, 1);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

/** Goma oscura con una marca clara por unidad de `u`. */
export function createBeltTexture(): DataTexture {
  const size = 16;
  const data = new Uint8Array(size * 4);
  for (let i = 0; i < size; i++) data.set(i < 2 ? [150, 150, 145, 255] : [38, 40, 43, 255], i * 4);
  const texture = new DataTexture(data, size, 1);
  texture.wrapS = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

const COILS = 9;
const COIL_RADIUS = 0.06;
/** Parte recta en cada extremo, como fracción del largo. */
const STRAIGHT = 0.08;

class Helix extends Curve<Vector3> {
  constructor() {
    super();
  }

  override getPoint(t: number, target = new Vector3()): Vector3 {
    const along = Math.min(1, Math.max(0, (t - STRAIGHT) / (1 - 2 * STRAIGHT)));
    const radius = COIL_RADIUS * Math.min(1, 12 * Math.min(along, 1 - along));
    const angle = along * COILS * 2 * Math.PI;
    return target.set(Math.cos(angle) * radius, t, Math.sin(angle) * radius);
  }
}

/** Muelle de un metro a lo largo de +Y. Se estira escalándolo en ese eje. */
export const createSpring = (): BufferGeometry =>
  new TubeGeometry(new Helix(), COILS * 16, 0.009, 5);
