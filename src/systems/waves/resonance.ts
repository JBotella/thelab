/** Hz a los que vibra entera una cuerda sujeta por los dos extremos. `density` en g/m. */
export const stringPitch = (length: number, tension: number, density: number): number =>
  Math.sqrt(tension / (density / 1000)) / (2 * length);

/**
 * Cuánto crece la vibración de una cuerda movida por un extremo: mucho cuando en ella cabe un
 * número entero de medias ondas. `ratio`: la frecuencia entre la de la cuerda entera.
 */
export const stringGain = (ratio: number, losses = 0.05): number =>
  1 / Math.hypot(Math.sin(Math.PI * ratio), losses);

/** Lo que suena de más un tubo por su boca: es como si midiera 0,6 radios más. */
export const END = 0.6;

/** Hz de un tubo tapado por un lado: caben un cuarto de onda, tres, cinco… */
export const tubePitch = (length: number, radius: number, speed: number, nth = 1): number =>
  ((2 * nth - 1) * speed) / (4 * (length + END * radius));

/** Cuántas veces más fuerte se oye dentro del tubo que en su boca. */
export function tubeGain(
  frequency: number,
  length: number,
  radius: number,
  speed: number,
  losses = 0.06,
): number {
  const turn = (2 * Math.PI * frequency * (length + END * radius)) / speed;
  return 1 / Math.hypot(Math.cos(turn), losses);
}
