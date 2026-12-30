import type { ApparatusReading, Balance } from '@/systems/apparatus';
import { BOARD_LINES } from '@/entities/electricity/switchboard';
import { formatQuantity } from './panelScreen';

const BACKGROUND = '#07130f';
const TEXT = '#d9efe6';
const DIM = '#a9c9bd';
const GRID = '#27443a';
/** Lo producido y lo gastado: se distinguen también sin ver bien los colores. */
export const MADE = '#3987e5';
export const SPENT = '#d95926';

/** Menos de esto es una fuga, no un consumo. */
const NOTHING = 0.05;
const watts = (value: number) =>
  formatQuantity({ value: Math.abs(value) < NOTHING ? 0 : value, unit: 'W', digits: 3 });

/** Puntos que caben en la gráfica, como poco. */
const FEWEST = 15;

/** Un tiempo, a ojo. */
export function roughTime(seconds: number): string {
  if (seconds < 90) return `${Math.max(1, Math.round(seconds))} s`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} min`;
  if (seconds < 172_800) return `${Math.round(seconds / 3600)} h`;
  return `${Math.round(seconds / 86_400)} días`;
}

/** El número redondo que deja sitio para `most`. */
function roundTop(most: number): number {
  const size = 10 ** Math.floor(Math.log10(Math.max(most, 1)));
  return [1, 2, 5, 10].map((step) => step * size).find((top) => top >= most)!;
}

function drawHistory(
  context: CanvasRenderingContext2D,
  { history, span, slots }: Balance,
  [left, top, right, bottom]: readonly [number, number, number, number],
  text: number,
): void {
  // Al empezar se estira: si no, ocuparía un rincón.
  const shown = Math.min(slots, Math.max(FEWEST, history.length));
  const most = roundTop(Math.max(10, ...history.flat()));
  const yOf = (value: number) => bottom - ((bottom - top) * value) / most;
  context.lineWidth = 1;
  context.strokeStyle = GRID;
  context.fillStyle = DIM;
  context.font = `600 ${text}px Bahnschrift, sans-serif`;
  context.textAlign = 'right';
  for (const part of [0, 0.5, 1]) {
    const y = yOf(most * part);
    context.beginPath();
    context.moveTo(left, y);
    context.lineTo(right, y);
    context.stroke();
    context.fillText(watts(most * part), left - text * 0.4, y);
  }
  context.textBaseline = 'top';
  context.textAlign = 'left';
  context.fillText(`hace ${roughTime((span * shown) / slots)}`, left, bottom + text * 0.35);
  context.textAlign = 'right';
  context.fillText('ahora', right, bottom + text * 0.35);
  context.textBaseline = 'middle';
  context.lineWidth = Math.max(2, text / 6);
  context.lineJoin = 'round';
  for (const [i, color] of [MADE, SPENT].entries()) {
    context.strokeStyle = color;
    // Lo gastado va a trazos.
    context.setLineDash(i === 1 ? [text * 0.7, text * 0.35] : []);
    context.beginPath();
    history.forEach((point, k) => {
      const x = right - ((history.length - 1 - k) / (shown - 1)) * (right - left);
      if (k === 0) context.moveTo(x, yOf(point[i]!));
      else context.lineTo(x, yOf(point[i]!));
    });
    context.stroke();
  }
  context.setLineDash([]);
}

/** Pantalla de un cuadro eléctrico: tres cifras arriba, la gráfica en medio y las salidas debajo. */
export function drawBalance(
  canvas: HTMLCanvasElement,
  { balance, status }: ApparatusReading,
): void {
  const context = canvas.getContext('2d');
  if (!context || !balance) return;
  const { width, height } = canvas;
  context.fillStyle = BACKGROUND;
  context.fillRect(0, 0, width, height);
  context.textBaseline = 'middle';
  const write = (text: string, x: number, y: number, size: number, color: string, room: number) => {
    context.fillStyle = color;
    const font = (px: number) => `600 ${Math.round(px)}px Bahnschrift, 'DIN Alternate', sans-serif`;
    context.font = font(size);
    const wide = context.measureText(text).width;
    if (wide > room) context.font = font((size * room) / wide);
    context.fillText(text, x, y);
  };
  const { sources, loads, on, waiting, level, left, charging } = balance;
  const spent = loads.reduce((sum, load) => sum + load, 0);
  const made = sources.reduce((sum, source) => sum + source, 0);
  // Solo las que dan algo: las cuatro no caben.
  const origins = sources
    .flatMap((source, i) =>
      source < NOTHING ? [] : [`${watts(source)} ${BOARD_LINES[i + 1]!.name.toLowerCase()}`],
    )
    .join(', ');
  const percent = (level ?? 0).toLocaleString('es', { style: 'percent', maximumFractionDigits: 0 });
  const trend =
    level === null
      ? 'no hay'
      : left === null
        ? 'ni sube ni baja'
        : charging > 0
          ? `llena en ${roughTime(left)}`
          : `quedan ${roughTime(left)}`;
  const tiles = [
    ['Produce', watts(made), origins || 'nada ahora', MADE],
    [
      'Gasta',
      watts(spent),
      charging > 0 ? `sobran ${watts(charging)}` : `faltan ${watts(-charging)}`,
      SPENT,
    ],
    ['Batería', level === null ? '—' : percent, trend, null],
  ] as const;
  const column = width / 3;
  tiles.forEach(([label, value, detail, color], i) => {
    const x = column * i + width * 0.03;
    const room = column - width * 0.04;
    context.textAlign = 'left';
    if (color) {
      // La muestra hace de leyenda de la gráfica.
      context.strokeStyle = color;
      context.lineWidth = height * 0.014;
      context.setLineDash(i === 1 ? [height * 0.03, height * 0.014] : []);
      context.beginPath();
      context.moveTo(x, height * 0.065);
      context.lineTo(x + width * 0.05, height * 0.065);
      context.stroke();
      context.setLineDash([]);
    }
    write(label, x + (color ? width * 0.062 : 0), height * 0.065, height * 0.062, DIM, room * 0.75);
    write(value, x, height * 0.17, height * 0.125, TEXT, room);
    write(detail, x, height * 0.27, height * 0.06, DIM, room);
  });
  drawHistory(
    context,
    balance,
    [width * 0.13, height * 0.36, width * 0.97, height * 0.74],
    height * 0.055,
  );
  context.textAlign = 'left';
  const outputs = loads
    .map(
      (load, i) =>
        `Salida ${i + 1}: ${on[i] ? watts(load) : waiting && i === 2 ? 'espera' : 'cortada'}`,
    )
    .join('   ');
  write(outputs, width * 0.03, height * 0.87, height * 0.062, TEXT, width * 0.94);
  if (status) write(status, width * 0.03, height * 0.95, height * 0.058, TEXT, width * 0.94);
}
