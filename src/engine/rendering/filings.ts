import type { Vec3 } from '@/core/math';

const BACKGROUND = '#a9ada3';
/** Filas y columnas por metro. */
const DENSITY = 62;

/** Cuánto se aparta cada grano de su fila, siempre igual: una cuadrícula perfecta no parece hierro. */
const jitter = (i: number, j: number) => {
  const wave = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return wave - Math.floor(wave) - 0.5;
};

/**
 * Limaduras sobre una bandeja: cada una es un grano que se pone en la dirección del campo. `field`
 * da T a unos metros del centro, en el plano de la bandeja; lo que suba no las gira.
 */
export function drawFilings(
  canvas: HTMLCanvasElement,
  width: number,
  depth: number,
  field: (x: number, z: number) => Vec3,
): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const scale = canvas.width / width;
  context.fillStyle = BACKGROUND;
  context.fillRect(0, 0, canvas.width, canvas.height);
  const [columns, rows] = [Math.round(width * DENSITY), Math.round(depth * DENSITY)];
  const step = width / columns;
  context.lineCap = 'round';
  for (let i = 0; i < columns; i++) {
    for (let j = 0; j < rows; j++) {
      const x = (i + 0.5 + jitter(i, j) * 0.6) * step - width / 2;
      const z = (j + 0.5 + jitter(j, i + 31) * 0.6) * (depth / rows) - depth / 2;
      const [bx, , bz] = field(x, z);
      const size = Math.hypot(bx, bz);
      // Con poco campo el rozamiento puede más: se quedan como cayeron.
      const share = Math.min(1, size / 1.2e-3);
      const angle = share < 0.12 ? jitter(i + 7, j + 3) * Math.PI : Math.atan2(bz, bx);
      const half = step * (0.32 + 0.42 * share);
      const [dx, dz] = [Math.cos(angle) * half, Math.sin(angle) * half];
      context.strokeStyle = `rgba(12, 13, 16, ${0.35 + 0.6 * share})`;
      context.lineWidth = Math.max(1, scale * step * (0.14 + 0.2 * share));
      context.beginPath();
      context.moveTo((x - dx + width / 2) * scale, (z - dz + depth / 2) * scale);
      context.lineTo((x + dx + width / 2) * scale, (z + dz + depth / 2) * scale);
      context.stroke();
    }
  }
}

/** Esfera de una brújula, con el norte arriba. */
export function drawCompassCard(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const half = canvas.width / 2;
  context.fillStyle = '#f4f1e4';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = '#20262a';
  for (let i = 0; i < 36; i++) {
    const angle = (i * Math.PI) / 18;
    const inner = i % 9 === 0 ? 0.78 : i % 3 === 0 ? 0.83 : 0.88;
    context.lineWidth = i % 9 === 0 ? 5 : 2;
    context.beginPath();
    context.moveTo(half * (1 + Math.sin(angle) * inner), half * (1 - Math.cos(angle) * inner));
    context.lineTo(half * (1 + Math.sin(angle) * 0.95), half * (1 - Math.cos(angle) * 0.95));
    context.stroke();
  }
  context.font = `700 ${half * 0.28}px Bahnschrift, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const [text, x, y] of [
    ['N', 0, -1],
    ['E', 1, 0],
    ['S', 0, 1],
    ['O', -1, 0],
  ] as const) {
    context.fillStyle = text === 'N' ? '#c3271b' : '#20262a';
    context.fillText(text, half * (1 + x * 0.6), half * (1 + y * 0.6));
  }
}
