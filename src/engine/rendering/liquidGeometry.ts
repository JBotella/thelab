import { BufferAttribute, BufferGeometry, DynamicDrawUsage } from 'three';
import { clamp } from '@/core/math';
import { profileHeight, radiusAt, type Profile } from '@/core/shell';

const SIDES = 40;
const DOWN = [0, -1] as const;
const UP = [0, 1] as const;
/** Anillos de la cara de arriba, en partes de su radio: con varios se puede revolver. */
const TOP = [1, 0.75, 0.5, 0.25, 0] as const;

/** Hacia dónde mira la pared en cada punto del contorno: hacia fuera y hacia arriba. */
const wallNormals = (profile: Profile) =>
  profile.map((_, i) => {
    const [[r0, y0], [r1, y1]] = [profile[Math.max(i - 1, 0)]!, profile[i + 1] ?? profile[i]!];
    const length = Math.hypot(y1 - y0, r0 - r1) || 1;
    return [(y1 - y0) / length, (r0 - r1) / length] as const;
  });

/** Malla del líquido de un recipiente, sin forma todavía. `shapeLiquid` la llena. */
export function createLiquid(profile: Profile): BufferGeometry {
  const geometry = new BufferGeometry();
  // Centro y borde del fondo, pared, y la cara de arriba, del borde al centro.
  const rings = profile.length + 2 + TOP.length;
  for (const name of ['position', 'normal']) {
    const attribute = new BufferAttribute(new Float32Array(rings * (SIDES + 1) * 3), 3);
    geometry.setAttribute(name, attribute.setUsage(DynamicDrawUsage));
  }
  const index: number[] = [];
  for (let ring = 0; ring < rings - 1; ring++) {
    for (let i = 0; i < SIDES; i++) {
      const a = ring * (SIDES + 1) + i;
      const b = a + SIDES + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  geometry.setIndex(index);
  return geometry;
}

/**
 * Lo llena hasta una altura, reutilizando la memoria de la malla. `slope`: m que sube la superficie
 * por cada metro hacia +X, con el recipiente inclinado.
 */
export function shapeLiquid(
  geometry: BufferGeometry,
  profile: Profile,
  depth: number,
  slope = 0,
  /** m que sube la superficie en un punto, si está revuelta. */
  ripple?: (x: number, z: number) => number,
): void {
  const height = profileHeight(profile);
  const normals = wallNormals(profile);
  const surface = radiusAt(profile, depth);
  const bottom = profile[0]![0];
  const rings = [
    { radius: 0, y: 0, normal: DOWN },
    { radius: bottom, y: 0, normal: DOWN },
    // Lo que queda por encima del nivel se pliega sobre la superficie.
    ...profile.map(([radius, y], i) =>
      y < depth
        ? { radius, y, normal: normals[i]! }
        : { radius: surface, y: depth, normal: normals[i]! },
    ),
    ...TOP.map((share) => ({ radius: surface * share, y: depth, normal: UP })),
  ];
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  rings.forEach((ring, k) => {
    for (let i = 0; i <= SIDES; i++) {
      const angle = (i / SIDES) * Math.PI * 2;
      const [x, z] = [Math.sin(angle), Math.cos(angle)];
      const vertex = k * (SIDES + 1) + i;
      const share = depth > 0 ? ring.y / depth : 0;
      const isTop = ripple !== undefined && ring.y === depth && depth > 0;
      const wave = isTop ? ripple(x * ring.radius, z * ring.radius) : 0;
      const y = clamp(ring.y + slope * x * ring.radius * share + wave, 0, height);
      // Al subir o bajar por la pared, sigue su forma.
      const fit = y === ring.y ? 1 : radiusAt(profile, y) / radiusAt(profile, ring.y);
      position.setXYZ(vertex, x * ring.radius * fit, y, z * ring.radius * fit);
      if (isTop && ring.normal === UP) {
        // Lo que se inclina ahí: es lo que hace que brille al moverse.
        const [px, pz, d] = [x * ring.radius, z * ring.radius, surface * 0.05];
        const [tx, tz] = [(wave - ripple(px + d, pz)) / d, (wave - ripple(px, pz + d)) / d];
        const long = Math.hypot(tx, 1, tz);
        normal.setXYZ(vertex, tx / long, 1 / long, tz / long);
      } else normal.setXYZ(vertex, x * ring.normal[0], ring.normal[1], z * ring.normal[0]);
    }
  });
  position.needsUpdate = true;
  normal.needsUpdate = true;
  geometry.computeBoundingSphere();
}
