import type { MeterReading } from '@/systems/thermal/Thermometer';
import { drawBacklight, SCREEN_DIM as DIM, SCREEN_TEXT as TEXT } from './backlight';

const LINE = '#ffd34d';

export const formatCelsius = (celsius: number) =>
  `${celsius.toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} °C`;

/** Lo que marca, o por qué no puede. */
export const describeCelsius = ({ celsius, problem }: MeterReading) =>
  celsius !== null ? formatCelsius(celsius) : problem === 'range' ? 'Fuera de escala' : 'Apagado';

/** Pantalla de un termómetro: lo que marca y, debajo, cómo ha ido cambiando. */
export function drawMeter(canvas: HTMLCanvasElement, reading: MeterReading | null): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const { width, height } = canvas;
  const isOn = reading !== null && reading.problem !== 'off';
  drawBacklight(context, isOn ? 'full' : 'off');
  if (!isOn) return;

  const font = (size: number) =>
    `600 ${Math.round(size)}px Bahnschrift, 'DIN Alternate', sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = TEXT;
  const isValue = reading.celsius !== null;
  context.font = font(Math.min(height * (isValue ? 0.5 : 0.28), width * (isValue ? 0.21 : 0.13)));
  context.fillText(describeCelsius(reading), width / 2, height * 0.32);

  const { samples } = reading.log;
  const known = samples.filter((sample) => sample !== null);
  if (known.length < 2) return;
  const [low, high] = [Math.min(...known), Math.max(...known)];
  // Con menos de un par de grados de diferencia, el ruido no parece una montaña.
  const span = Math.max(high - low, 2);
  context.strokeStyle = DIM;
  context.lineWidth = Math.max(1, height / 160);
  context.strokeRect(width * 0.06, height * 0.6, width * 0.88, height * 0.32);
  context.strokeStyle = LINE;
  context.lineWidth = Math.max(1, height / 60);
  context.lineJoin = 'round';
  context.beginPath();
  let isDown = false;
  samples.forEach((sample, i) => {
    if (sample === null) return void (isDown = false);
    const x = width * (0.06 + (0.88 * i) / (samples.length - 1));
    const y = height * (0.89 - (0.26 * (sample - low)) / span);
    if (isDown) context.lineTo(x, y);
    else context.moveTo(x, y);
    isDown = true;
  });
  context.stroke();
}
