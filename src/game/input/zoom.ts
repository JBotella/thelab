import { clamp } from '@/core/math';

export const MAX_ZOOM = 8;
/** Lo que acerca cada paso de la rueda. */
const STEP = 1.2;
/** Píxeles de un paso, y de una línea en los navegadores que cuentan por líneas. */
const NOTCH = 100;
const LINE = 33;

/** Aumento después de girar la rueda: hacia delante acerca. En un panel táctil, poco a poco. */
export function zoomAfter(
  zoom: number,
  { deltaY, deltaMode }: Pick<WheelEvent, 'deltaY' | 'deltaMode'>,
): number {
  const notches = clamp((deltaY * (deltaMode === 0 ? 1 : LINE)) / NOTCH, -1, 1);
  const next = clamp(zoom * STEP ** -notches, 1, MAX_ZOOM);
  // Al volver no se queda en 1,0000001.
  return next < 1.01 ? 1 : next;
}

/** Campo de visión, en grados, con el que todo se ve `zoom` veces más grande. */
export const zoomedFov = (fov: number, zoom: number): number =>
  (2 * Math.atan(Math.tan((fov * Math.PI) / 360) / zoom) * 180) / Math.PI;
