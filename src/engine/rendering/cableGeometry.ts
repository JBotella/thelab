import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  CubicBezierCurve3,
  DynamicDrawUsage,
  Vector3,
  type Curve,
} from 'three';

export const CABLE_SEGMENTS = 75;
const SEGMENTS = CABLE_SEGMENTS;
const SIDES = 10;
/** Parte de la distancia que el cable avanza recto al salir de cada borne, con un máximo. */
const EXIT = 0.35;
const MAX_EXIT = 0.6;
/** Media anchura del corte de un cable fundido, respecto a su largo. */
const CUT = 0.09;

export interface CableEnd {
  readonly point: Vector3;
  /** Unitario: hacia dónde sale. */
  readonly direction: Vector3;
}

/** Malla de un cable, sin forma todavía. `shapeCable` la coloca cada vez que se mueve. */
export function createCable(): BufferGeometry {
  const geometry = new BufferGeometry();
  const vertices = (SEGMENTS + 1) * SIDES;
  for (const name of ['position', 'normal']) {
    const attribute = new BufferAttribute(new Float32Array(vertices * 3), 3);
    geometry.setAttribute(name, attribute.setUsage(DynamicDrawUsage));
  }
  const index: number[] = [];
  for (let i = 0; i < SEGMENTS; i++) {
    for (let k = 0; k < SIDES; k++) {
      const [a, b] = [i * SIDES + k, i * SIDES + ((k + 1) % SIDES)];
      // Con la cara hacia fuera: al revés se vería el interior del tubo.
      index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
    }
  }
  geometry.setIndex(index);
  return geometry;
}

/** Curva de un extremo al otro, reutilizando la memoria de la malla. `cut`: partida por la mitad. */
export function shapeCable(
  geometry: BufferGeometry,
  from: CableEnd,
  to: CableEnd,
  radius: number,
  cut = false,
): void {
  const exit = Math.min(from.point.distanceTo(to.point) * EXIT, MAX_EXIT);
  const curve = new CubicBezierCurve3(
    from.point,
    from.point.clone().addScaledVector(from.direction, exit),
    to.point.clone().addScaledVector(to.direction, exit),
    to.point,
  );
  sweep(geometry, curve, radius, cut);
}

/** Un cable que pasa por esos puntos. */
export function threadCable(
  geometry: BufferGeometry,
  points: readonly (readonly [number, number, number])[],
  radius: number,
  cut = false,
): void {
  const curve = new CatmullRomCurve3(points.map((point) => new Vector3(...point)));
  sweep(geometry, curve, radius, cut);
}

function sweep(
  geometry: BufferGeometry,
  curve: Curve<Vector3>,
  radius: number,
  cut: boolean,
): void {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const side = new Vector3();
  const [center, tangent, up, outward] = [
    new Vector3(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
  ];
  for (let i = 0; i <= SEGMENTS; i++) {
    curve.getPoint(i / SEGMENTS, center);
    curve.getTangent(i / SEGMENTS, tangent);
    // La sección avanza girando lo mínimo, para que el cable no se retuerza.
    if (i === 0) side.set(-tangent.z, 0, tangent.x);
    side.addScaledVector(tangent, -side.dot(tangent));
    if (side.lengthSq() < 1e-8) side.set(1, 0, 0).addScaledVector(tangent, -tangent.x);
    side.normalize();
    up.crossVectors(tangent, side);
    for (let k = 0; k < SIDES; k++) {
      const angle = (k / SIDES) * 2 * Math.PI;
      outward
        .set(0, 0, 0)
        .addScaledVector(side, Math.cos(angle))
        .addScaledVector(up, Math.sin(angle));
      const index = i * SIDES + k;
      normal.setXYZ(index, outward.x, outward.y, outward.z);
      const severed = cut && Math.abs(i / SEGMENTS - 0.5) < CUT;
      outward.multiplyScalar(severed ? 0 : radius).add(center);
      position.setXYZ(index, outward.x, outward.y, outward.z);
    }
  }
  position.needsUpdate = true;
  normal.needsUpdate = true;
  geometry.computeBoundingSphere();
}
