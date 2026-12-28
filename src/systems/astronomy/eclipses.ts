import { add, cross, dot, scale, type Vec3 } from '@/core/math';

/** Un astro en el cielo: hacia dónde está, unitario, y rad de su centro al borde. */
export interface Seen {
  readonly way: Vec3;
  readonly size: number;
}

/** rad entre dos direcciones. */
export const angleBetween = (a: Vec3, b: Vec3) => Math.atan2(Math.hypot(...cross(a, b)), dot(a, b));

/** Parte de un disco que tapa otro, de 0 a 1. `apart`: entre sus centros. */
export function coverOf(size: number, other: number, apart: number): number {
  if (apart >= size + other) return 0;
  if (apart <= Math.abs(size - other)) return Math.min(1, (other / size) ** 2);
  const [a, b, d] = [size, other, apart];
  // Área de la lente que comparten dos círculos.
  const first = a * a * Math.acos((d * d + a * a - b * b) / (2 * d * a));
  const second = b * b * Math.acos((d * d + b * b - a * a) / (2 * d * b));
  const corner = Math.sqrt((a + b - d) * (d + a - b) * (d - a + b) * (d + a + b)) / 2;
  return (first + second - corner) / (Math.PI * a * a);
}

/** Dónde cae un astro en la sombra de otro. Todo, en radios del que la recibe. */
export interface Shade {
  /** Del eje de la sombra al centro del astro. */
  readonly offset: Vec3;
  /** Dentro no llega nada del sol; hasta la penumbra, solo una parte. */
  readonly umbra: number;
  readonly penumbra: number;
}

/**
 * Sombra de un cuerpo de radio `radius` sobre otro que está en `target`, visto desde el primero.
 * `sun`: hacia el sol, que mide `sunRadius` y está a `sunFar`. Todo en m. null si está delante.
 */
export function shadeOn(
  target: Vec3,
  targetRadius: number,
  radius: number,
  sun: Vec3,
  sunRadius: number,
  sunFar: number,
): Shade | null {
  const behind = -dot(target, sun);
  if (behind <= 0) return null;
  const offset = add(target, scale(sun, behind));
  const narrows = (behind * (sunRadius - radius)) / sunFar;
  const widens = (behind * (sunRadius + radius)) / sunFar;
  return {
    offset: scale(offset, 1 / targetRadius),
    umbra: Math.max(0, radius - narrows) / targetRadius,
    penumbra: (radius + widens) / targetRadius,
  };
}

/** Parte del astro que está dentro de la sombra, de 0 a 1. */
export const depthOf = ({ offset, umbra }: Shade) => coverOf(1, umbra, Math.hypot(...offset));

const RAD = Math.PI / 180;
/** Hasta aquí se amplía todo por igual, y a partir de aquí cada cosa está donde le toca. */
const [CLOSE, FREE] = [2.5 * RAD, 12 * RAD];

/**
 * El Sol y la Luna se proyectan `times` veces más grandes. Para que se toquen cuando se tocan de
 * verdad, cerca del Sol también se amplía lo que los separa. Devuelve dónde dibujar `way`.
 */
export function spreadFrom(sun: Vec3, way: Vec3, times: number): Vec3 {
  const apart = angleBetween(sun, way);
  if (times === 1 || apart >= FREE || apart < 1e-9) return way;
  const drawn =
    apart <= CLOSE
      ? apart * times
      : CLOSE * times + ((apart - CLOSE) / (FREE - CLOSE)) * (FREE - CLOSE * times);
  const aside = add(way, scale(sun, -dot(way, sun)));
  const out = scale(aside, 1 / Math.hypot(...aside));
  return add(scale(sun, Math.cos(drawn)), scale(out, Math.sin(drawn)));
}
