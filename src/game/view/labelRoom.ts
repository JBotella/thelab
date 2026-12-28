/** Un rótulo en la pantalla: su centro y la mitad de su ancho y de su alto. */
export interface LabelBox {
  readonly x: number;
  readonly y: number;
  readonly halfWide: number;
  readonly halfHigh: number;
  /** Lo que se puede mover hacia arriba si choca, por orden de preferencia. El primero es no moverse. */
  readonly shifts: readonly number[];
  /** Dónde se quedó la última vez: si sigue cabiendo, no salta. */
  readonly last: number | null;
}

/** Aire entre uno y otro, en partes de su alto. */
const AIR = 0.15;

/**
 * Hace sitio a cada uno, por orden: el que choca con otro anterior se aparta, y el que no cabe en
 * ninguna parte no sale (null).
 */
export function makeRoom(boxes: readonly LabelBox[]): (number | null)[] {
  const placed: { x: number; y: number; halfWide: number; halfHigh: number }[] = [];
  return boxes.map(({ x, y, halfWide, halfHigh, shifts, last }) => {
    const wanted = last !== null && shifts.includes(last) ? [last, ...shifts] : shifts;
    for (const shift of wanted) {
      const at = y + shift;
      const clashes = placed.some(
        (one) =>
          Math.abs(one.x - x) < one.halfWide + halfWide &&
          Math.abs(one.y - at) < (one.halfHigh + halfHigh) * (1 + AIR),
      );
      if (clashes) continue;
      placed.push({ x, y: at, halfWide, halfHigh });
      return shift;
    }
    return null;
  });
}
