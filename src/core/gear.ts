/**
 * Geometría de engranajes rectos. El módulo es el tamaño del diente: dos engranajes encajan si
 * lo comparten. Radio primitivo = dientes × módulo / 2; es el que cuenta para la transmisión.
 */
export interface GearSize {
  readonly teeth: number;
  readonly module: number;
}

export const pitchRadius = ({ teeth, module }: GearSize) => (teeth * module) / 2;
export const outerRadius = (gear: GearSize) => pitchRadius(gear) + gear.module;
export const rootRadius = (gear: GearSize) => pitchRadius(gear) - 1.25 * gear.module;

/** Medio ancho del diente en la raíz y en la punta, en fracciones del paso. Deja algo de holgura. */
const ROOT_HALF_WIDTH = 0.32;
const TIP_HALF_WIDTH = 0.12;

/**
 * Contorno en polares, en sentido antihorario visto desde +Y. El primer diente está centrado en
 * el ángulo 0 (+X); un giro positivo alrededor de Y aumenta el ángulo.
 */
export function gearOutline(gear: GearSize): { angle: number; radius: number }[] {
  const pitch = (2 * Math.PI) / gear.teeth;
  const [root, tip] = [rootRadius(gear), outerRadius(gear)];
  return Array.from({ length: gear.teeth }, (_, tooth) => [
    { angle: (tooth - ROOT_HALF_WIDTH) * pitch, radius: root },
    { angle: (tooth - TIP_HALF_WIDTH) * pitch, radius: tip },
    { angle: (tooth + TIP_HALF_WIDTH) * pitch, radius: tip },
    { angle: (tooth + ROOT_HALF_WIDTH) * pitch, radius: root },
  ]).flat();
}

export function gearArea(gear: GearSize): number {
  const outline = gearOutline(gear);
  return outline.reduce((area, { angle, radius }, i) => {
    const next = outline[(i + 1) % outline.length]!;
    return area + (radius * next.radius * Math.sin(next.angle - angle)) / 2;
  }, 0);
}
