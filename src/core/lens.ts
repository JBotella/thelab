import type { Vec3 } from './math';

/** Lente de caras redondas a lo largo de Y. Con `curvature` negativa, las caras son huecas. */
export interface LensSize {
  readonly radius: number;
  /** Grosor en el borde. */
  readonly edge: number;
  /** Radio de la esfera de cada cara; positivo si la lente es más gruesa en el centro. */
  readonly curvature: number;
}

/** Cuánto sobresale cada cara en el centro respecto al borde; negativo si se hunde. */
export function sagOf({ radius, curvature }: LensSize): number {
  const sphere = Math.abs(curvature);
  return Math.sign(curvature) * (sphere - Math.sqrt(Math.max(0, sphere ** 2 - radius ** 2)));
}

/** Altura de la cara de arriba a cierta distancia del eje. */
export const faceAt = (lens: LensSize, r: number) =>
  lens.edge / 2 + sagOf(lens) - sagOf({ ...lens, radius: r });

export function lensVolume(lens: LensSize): number {
  const sag = sagOf(lens);
  const cap = (Math.PI * sag ** 2 * (3 * Math.abs(lens.curvature) - Math.abs(sag))) / 3;
  return Math.PI * lens.radius ** 2 * lens.edge + 2 * Math.sign(sag) * cap;
}

/** Esquinas de un prisma de base triangular alrededor de Y, en X y Z. `side` es el lado. */
export const triangleOf = (side: number): readonly (readonly [x: number, z: number])[] =>
  [0, 1, 2].map((i) => {
    const angle = (i * 2 * Math.PI) / 3;
    const radius = side / Math.sqrt(3);
    return [Math.sin(angle) * radius, Math.cos(angle) * radius] as const;
  });

/** Hasta dónde llega una lente en una dirección unitaria. */
export function lensExtent(lens: LensSize, [x, y, z]: Vec3): number {
  const across = Math.hypot(x, z);
  const rim = (Math.abs(y) * lens.edge) / 2 + lens.radius * across;
  // La cara abombada llega más lejos que el borde si se la mira de frente.
  if (lens.curvature <= 0 || across > lens.radius / lens.curvature) return rim;
  const center = lens.edge / 2 + sagOf(lens) - lens.curvature;
  return Math.max(rim, Math.abs(y) * center + lens.curvature);
}
