import type { MeterReading } from '@/systems/thermal/Thermometer';

const BACKGROUND = '#07130f';
const TEXT = '#d9efe6';
const DIM = '#a9c9bd';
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
  context.fillStyle = BACKGROUND;
  context.fillRect(0, 0, width, height);
  if (!reading || reading.problem === 'off') return;

  const font = (size: number) =>
    `600 ${Math.round(size)}px Bahnschrift, 'DIN Alternate', sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = TEXT;
  const isValue = reading.celsius !== null;
  context.font = font(Math.min(height * (isValue ? 0.42 : 0.24), width * (isValue ? 0.19 : 0.12)));
  context.fillText(describeCelsius(reading), width / 2, height * 0.32);

  const { samples } = reading.log;
  const known = samples.filter((sample) => sample !== null);
  if (known.length < 2) return;
  const [low, high] = [Math.min(...known), Math.max(...known)];
  // Con menos de un par de grados de diferencia, el ruido no parece una montaña.
  const span = Math.max(high - low, 2);
  context.strokeStyle = DIM;
  context.lineWidth = 1;
  context.strokeRect(width * 0.06, height * 0.6, width * 0.88, height * 0.32);
  context.strokeStyle = LINE;
  context.lineWidth = Math.max(2, height / 60);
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
