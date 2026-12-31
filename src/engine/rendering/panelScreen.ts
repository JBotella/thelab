import type { ApparatusReading, Curve, Quantity } from '@/systems/apparatus';
import { drawBacklight, SCREEN_DIM as DIM, SCREEN_TEXT as TEXT } from './backlight';

const LINE = '#ffd34d';

const PREFIXES = [
  [1e9, 'G'],
  [1e6, 'M'],
  [1e3, 'k'],
  [1, ''],
  [1e-3, 'm'],
  [1e-6, 'µ'],
  [1e-9, 'n'],
] as const;
/** Unidades que se dicen con miles y milésimas. */
const SCALABLE = new Set(['V', 'A', 'W', 'Ω', 'N', 'Hz', 'T', 's', 'Pa', 'Wh']);

/** Un número con su unidad, como lo pondría un instrumento. */
export function formatQuantity({
  value,
  unit,
  digits = 3,
}: Omit<Quantity, 'key' | 'label'>): string {
  if (value === null) return '—';
  if (unit === 'kg' && Math.abs(value) < 1 && value !== 0) {
    return formatQuantity({ value: value * 1000, unit: 'g', digits });
  }
  const size = Math.abs(value);
  const [scale, prefix] =
    SCALABLE.has(unit) && size > 0
      ? (PREFIXES.find(([from]) => size >= from * 0.9995) ?? PREFIXES.at(-1)!)
      : ([1, ''] as const);
  const number = (value / scale).toLocaleString('es', { maximumSignificantDigits: digits });
  return `${number}${unit || prefix ? ' ' : ''}${prefix}${unit}`;
}

const font = (size: number) => `600 ${Math.round(size)}px Bahnschrift, 'DIN Alternate', sans-serif`;

function drawCurve(context: CanvasRenderingContext2D, curve: Curve, top: number): void {
  const { width, height } = context.canvas;
  const { points } = curve;
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys, 0), Math.max(...ys, 1e-12)];
  const [left, right, bottom] = [width * 0.05, width * 0.95, height * 0.94];
  context.strokeStyle = DIM;
  context.lineWidth = Math.max(1, height / 200);
  context.strokeRect(left, top, right - left, bottom - top);
  context.strokeStyle = LINE;
  context.lineWidth = Math.max(2, height / 90);
  context.lineJoin = 'round';
  context.beginPath();
  points.forEach(([x, y], i) => {
    const at = [
      left + ((right - left) * (x - x0)) / (x1 - x0 || 1),
      bottom - ((bottom - top) * (y - y0)) / (y1 - y0 || 1),
    ] as const;
    if (i === 0) context.moveTo(...at);
    else context.lineTo(...at);
  });
  context.stroke();
}

/** Con cada número de renglones, lo que ocupan la cifra grande y cada uno, en partes del alto. */
const LAYOUTS = [
  [0.8, 0],
  [0.56, 0.3],
  [0.48, 0.22],
  [0.4, 0.175],
] as const;

/** Pantalla de un aparato: lo principal en grande y, debajo, lo demás o su gráfica. */
export function drawPanel(canvas: HTMLCanvasElement, reading: ApparatusReading | null): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const { width, height } = canvas;
  const [main, ...rest] = reading?.quantities ?? [];
  drawBacklight(context, main ? 'full' : 'off');
  if (!reading || !main) return;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const write = (text: string, y: number, size: number, color: string) => {
    context.fillStyle = color;
    context.font = font(size);
    const wide = context.measureText(text).width;
    if (wide > width * 0.94) context.font = font((size * width * 0.94) / wide);
    context.fillText(text, width / 2, y);
  };
  const isWide = width / height > 2.6;
  const hasCurve = (reading.curve?.points.length ?? 0) > 1;
  const isShort = isWide || (rest.length === 0 && !hasCurve && !reading.status);
  const text = main.value === null && reading.status ? reading.status : formatQuantity(main);
  if (isShort) return write(text, height * 0.52, height * 0.7, TEXT);
  if (hasCurve) {
    write(text, height * 0.26, height * 0.38, TEXT);
    return drawCurve(context, reading.curve!, height * 0.5);
  }
  const lines = [
    ...(reading.status && main.value !== null ? [reading.status] : []),
    ...rest.map((quantity) => `${quantity.label}: ${formatQuantity(quantity)}`),
  ].slice(0, 3);
  // Con menos que decir, más grande.
  const [big, small] = LAYOUTS[lines.length]!;
  const top = (1 - big - small * lines.length) / 2;
  write(text, height * (top + big / 2 + 0.01), height * big * 0.92, TEXT);
  lines.forEach((line, i) =>
    write(line, height * (top + big + small * (i + 0.5)), height * small * 0.86, DIM),
  );
}
