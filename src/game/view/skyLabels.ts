import { BufferGeometry, CanvasTexture, Float32BufferAttribute, SRGBColorSpace } from 'three';
import type { Vec3 } from '@/core/math';

export interface SkyLabel {
  readonly text: string;
  /** Dirección, unitaria. */
  readonly at: Vec3;
  readonly color: string;
  /** m de alto de la letra en la cúpula. */
  readonly size: number;
  /** m que baja, para no tapar lo que nombra. Mengua al ampliar, como la letra. */
  readonly drop: number;
  /** m que baja además si lo que nombra tiene tamaño: no mengua. */
  readonly clear?: number;
  /** Aumento a partir del que sale. */
  readonly tier?: number;
}

const FONT = 'Bahnschrift, "DIN Alternate", "Arial Narrow", sans-serif';
const WIDTH = 2048;
const ROW = 56;
const LETTER = 40;

/**
 * Muchos nombres en una sola textura y una sola malla: cuestan lo que uno. Cada uno es un
 * rectángulo que el shader pone derecho y de cara al centro de la cúpula.
 */
export function createLabels(labels: readonly SkyLabel[]) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  const font = `600 ${LETTER}px ${FONT}`;
  context.font = font;
  let [x, row] = [0, 0];
  const spots = labels.map(({ text }) => {
    const wide = Math.ceil(context.measureText(text).width) + 12;
    if (x + wide > WIDTH) [x, row] = [0, row + 1];
    const spot = { x, row, wide };
    x += wide;
    return spot;
  });
  canvas.width = WIDTH;
  canvas.height = (row + 1) * ROW;
  // Al cambiar de tamaño, el lienzo olvida la letra.
  context.font = font;
  context.textBaseline = 'middle';
  labels.forEach(({ text, color }, i) => {
    context.fillStyle = color;
    context.fillText(text, spots[i]!.x + 6, (spots[i]!.row + 0.54) * ROW);
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;

  const [corners, extras, uvs, index]: [number[], number[], number[], number[]] = [[], [], [], []];
  labels.forEach(({ size, drop, clear = 0, tier = 0 }, i) => {
    const { x: left, row: line, wide } = spots[i]!;
    const [halfWide, halfHigh] = [((wide / LETTER) * size) / 2, ((ROW / LETTER) * size) / 2];
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const) {
      corners.push((u * 2 - 1) * halfWide, (v * 2 - 1) * halfHigh - drop);
      extras.push(clear, tier);
      uvs.push((left + u * wide) / WIDTH, 1 - ((line + 1 - v) * ROW) / canvas.height);
    }
    const first = i * 4;
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(new Float32Array(labels.length * 12), 3),
  );
  geometry.setAttribute('corner', new Float32BufferAttribute(corners, 2));
  geometry.setAttribute('extra', new Float32BufferAttribute(extras, 2));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  moveLabels(
    geometry,
    labels.map(({ at }) => at),
  );
  return { geometry, texture };
}

/** Lleva cada nombre a su nueva dirección. */
export function moveLabels(geometry: BufferGeometry, places: readonly Vec3[]): void {
  const position = geometry.getAttribute('position');
  places.forEach(([x, y, z], i) => {
    for (let corner = 0; corner < 4; corner++) position.setXYZ(i * 4 + corner, x, y, z);
  });
  position.needsUpdate = true;
}
