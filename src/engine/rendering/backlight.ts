/** Las pantallas llevan luz detrás: se leen a oscuras, y más en el centro que en los bordes. */
const [CENTER, EDGE] = ['#14503f', '#0a2a22'] as const;
/** Donde hay gráficas de varios colores, menos luz para que se distingan. */
const [SOFT_CENTER, SOFT_EDGE] = ['#0d3329', '#071b16'] as const;
const OFF = '#07100d';

export const SCREEN_TEXT = '#effff8';
export const SCREEN_DIM = '#bfe3d6';

export function drawBacklight(
  context: CanvasRenderingContext2D,
  light: 'full' | 'soft' | 'off',
): void {
  const { width, height } = context.canvas;
  if (light === 'off') context.fillStyle = OFF;
  else {
    const [x, y] = [width / 2, height / 2];
    const lit = context.createRadialGradient(x, y, 0, x, y, Math.hypot(x, y));
    lit.addColorStop(0, light === 'full' ? CENTER : SOFT_CENTER);
    lit.addColorStop(1, light === 'full' ? EDGE : SOFT_EDGE);
    context.fillStyle = lit;
  }
  context.fillRect(0, 0, width, height);
}
