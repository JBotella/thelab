/** Alturas que puede tener el dibujo de una pantalla, en píxeles. */
const STEPS = [64, 96, 128, 192, 256, 384, 512, 768, 1024] as const;
/** Se dibuja con algo más de lo que se ve, para que las letras queden nítidas. */
const MARGIN = 1.15;
/** Hasta que no sobra bastante no se encoge: en el límite, estaría cambiando sin parar. */
const SPARE = 2.2;
/** Ancho máximo del dibujo. */
const WIDEST = 2048;
/** Por debajo de esto no se lee nada. */
export const UNREADABLE = 4;
export const FIRST_STEP = 256;

/** Píxeles de alto que ocupa en la vista; `lens`, lo que aumenta: 1 / tan(campo / 2). */
export const pixelsSeen = (height: number, distance: number, lens: number, view: number): number =>
  (height * lens * view) / (2 * Math.max(distance, 0.01));

/** El alto que le toca a una pantalla que se ve con `seen` píxeles y ahora tiene `current`. */
export function stepFor(seen: number, current: number): number {
  const needed = seen * MARGIN;
  if (needed <= current && needed * SPARE >= current) return current;
  return STEPS.find((step) => step >= needed) ?? STEPS.at(-1)!;
}

/** Ancho y alto del dibujo, con la forma de la pantalla. */
export function canvasSize(step: number, ratio: number): readonly [width: number, height: number] {
  const height = Math.min(step, WIDEST / ratio);
  return [Math.max(1, Math.round(height * ratio)), Math.max(1, Math.round(height))];
}
