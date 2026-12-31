import type { Waves } from '@/systems/electricity/devices';
import { voltsPerDivision } from '@/systems/electricity/waveform';
import { drawBacklight, SCREEN_DIM as TEXT } from './backlight';

/** Divisiones por encima y por debajo del centro. */
const ROWS = 4;
export const CHANNEL_COLORS = ['#ffd34d', '#5fd0ff'] as const;
const GRID = '#1d3a31';
const AXIS = '#3b6a5b';

const format = (value: number) => value.toLocaleString('es', { maximumFractionDigits: 3 });

/** Dibuja la pantalla de un osciloscopio; sin `waves`, apagada. Sirve para el juego y la interfaz. */
export function drawScope(canvas: HTMLCanvasElement, waves: Waves | null): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const { width, height } = canvas;
  drawBacklight(context, waves ? 'soft' : 'off');
  if (!waves) return;

  const line = (x1: number, y1: number, x2: number, y2: number, color: string) => {
    context.strokeStyle = color;
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
  };
  context.lineWidth = Math.max(1, height / 256);
  const rowHeight = height / (ROWS * 2);
  for (let row = 1; row < ROWS * 2; row++) {
    line(0, row * rowHeight, width, row * rowHeight, row === ROWS ? AXIS : GRID);
  }
  // Una columna por segundo.
  for (let second = 1; second < waves.seconds; second++) {
    const x = width * (1 - second / waves.seconds);
    line(x, 0, x, height, GRID);
  }

  const volts = voltsPerDivision(waves.channels, ROWS);
  context.lineWidth = Math.max(2, height / 130);
  context.lineJoin = 'round';
  waves.channels.forEach((samples, channel) => {
    context.strokeStyle = CHANNEL_COLORS[channel] ?? TEXT;
    context.beginPath();
    samples.forEach((value, i) => {
      // Lo último medido entra por la derecha.
      const x = width * (1 - (samples.length - 1 - i) / (waves.capacity - 1));
      const y = height / 2 - (value / volts) * rowHeight;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.stroke();
  });

  context.fillStyle = TEXT;
  context.font = `600 ${Math.round(height * 0.07)}px Bahnschrift, 'DIN Alternate', sans-serif`;
  context.textBaseline = 'bottom';
  context.fillText(`${format(volts)} V/div`, width * 0.02, height * 0.98);
  context.textAlign = 'right';
  context.fillText('1 s/div', width * 0.98, height * 0.98);
  context.textAlign = 'left';
}
