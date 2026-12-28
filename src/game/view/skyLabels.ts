import {
  type BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  type Mesh,
  type PerspectiveCamera,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { makeRoom, type LabelBox } from './labelRoom';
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
  /** m que se puede mover hacia arriba si choca con otro. Sin nada, o sale en su sitio o no sale. */
  readonly shifts?: readonly number[];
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
  // Lo que se aparta de su sitio, y si cabe.
  geometry.setAttribute(
    'nudge',
    new Float32BufferAttribute(
      labels.flatMap(() => [0, 1, 0, 1, 0, 1, 0, 1]),
      2,
    ),
  );
  geometry.setAttribute('extra', new Float32BufferAttribute(extras, 2));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  moveLabels(
    geometry,
    labels.map(({ at }) => at),
  );
  /** Medio ancho y medio alto de cada uno, en m, sin ampliar. */
  const halves = labels.map(
    ({ size }, i) => [((spots[i]!.wide / LETTER) * size) / 2, size / 2] as const,
  );
  return { geometry, texture, halves };
}

/** Cuánto encoge la letra al ampliar. En el shader está la misma cuenta. */
export const SHRINK = -0.65;

/** Un juego de rótulos ya dibujado, para repartir el sitio entre todos. */
export interface LabelSet {
  readonly labels: readonly SkyLabel[];
  readonly halves: readonly (readonly [number, number])[];
  readonly mesh: Mesh;
  readonly fade: () => number;
  /** Los de número más bajo eligen antes. */
  readonly order: number;
}

const way = new Vector3();
const spot = new Vector3();

/** Aparta los rótulos que se pisan en la pantalla. `radius`: m del centro de la cúpula a ellos. */
export function spreadLabels(
  sets: Iterable<LabelSet>,
  camera: PerspectiveCamera,
  zoom: number,
  radius: number,
): void {
  const shrink = zoom ** SHRINK;
  const wide = (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect * 1.2) / camera.zoom;
  const found: { nudge: BufferAttribute; i: number; box: LabelBox; far: number }[] = [];
  for (const { labels, halves, mesh, fade } of [...sets].sort((a, b) => a.order - b.order)) {
    if (fade() < 0.05) continue;
    const position = mesh.geometry.getAttribute('position');
    const nudge = mesh.geometry.getAttribute('nudge') as BufferAttribute;
    labels.forEach(({ drop, clear = 0, tier = 0, shifts = [] }, i) => {
      if (zoom < tier * 0.9) return;
      way
        .fromBufferAttribute(position, i * 4)
        .normalize()
        .transformDirection(mesh.matrixWorld);
      if (way.y < 0) return;
      spot.setFromMatrixPosition(mesh.matrixWorld).addScaledVector(way, radius);
      spot.applyMatrix4(camera.matrixWorldInverse);
      const far = -spot.z;
      if (far <= 0.1 || Math.abs(spot.x) > far * wide) return;
      const [halfWide, halfHigh] = halves[i]!;
      const k = shrink / far;
      const box: LabelBox = {
        x: spot.x / far,
        y: (spot.y - clear) / far - drop * k,
        halfWide: halfWide * k,
        halfHigh: halfHigh * k,
        shifts: [0, ...shifts].map((one) => one * k),
        last: nudge.getY(i * 4) > 0 ? nudge.getX(i * 4) * k : null,
      };
      found.push({ nudge, i, box, far: k });
    });
  }
  makeRoom(found.map(({ box }) => box)).forEach((shift, order) => {
    const { nudge, i, far: k } = found[order]!;
    for (let corner = 0; corner < 4; corner++) {
      nudge.setXY(i * 4 + corner, (shift ?? 0) / k, shift === null ? 0 : 1);
    }
    nudge.needsUpdate = true;
  });
}

/** Lleva cada nombre a su nueva dirección. */
export function moveLabels(geometry: BufferGeometry, places: readonly Vec3[]): void {
  const position = geometry.getAttribute('position');
  places.forEach(([x, y, z], i) => {
    for (let corner = 0; corner < 4; corner++) position.setXYZ(i * 4 + corner, x, y, z);
  });
  position.needsUpdate = true;
}
