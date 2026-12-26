import type { StrokeSize } from '@/entities/types';

/** Los cuatro tiempos: el cigüeñal da dos vueltas, y solo empuja en uno de ellos. */
export const STROKES = [
  { name: 'Admisión', detail: 'entra aire con gasolina' },
  { name: 'Compresión', detail: 'el pistón la aprieta' },
  { name: 'Explosión', detail: 'arde y empuja el pistón' },
  { name: 'Escape', detail: 'salen los gases' },
] as const;

/**
 * Explosiones por segundo a las que suena, según los rad/s a los que gira: un golpe en cada vuelta,
 * uno fuerte y otro flojo, porque explota una vez cada dos.
 */
export const beatsAt = (speed: number) => Math.abs(speed) / (2 * Math.PI);

/** rad que gira el cigüeñal en un ciclo completo. */
export const CYCLE = 4 * Math.PI;

const inCycle = (angle: number) => ((angle % CYCLE) + CYCLE) % CYCLE;

export const strokeAt = (angle: number): 0 | 1 | 2 | 3 =>
  Math.min(3, Math.floor(inCycle(angle) / Math.PI)) as 0 | 1 | 2 | 3;

/** rad/s a partir de los que cada tiempo dura menos de medio segundo. */
const READABLE = 2 * Math.PI;

/** En qué tiempo está; null si va tan deprisa que no daría tiempo a leerlo. */
export const describeStroke = (angle: number, speed: number): string | null => {
  if (Math.abs(speed) > READABLE * 1.01) return null;
  const stroke = strokeAt(angle);
  const { name, detail } = STROKES[stroke];
  return `${stroke + 1}. ${name}: ${detail}`;
};

/** m del eje del cigüeñal al bulón del pistón. A 0 rad está arriba del todo. */
export function pistonAt(angle: number, { crank, rod }: StrokeSize): number {
  const across = crank * Math.sin(angle);
  return crank * Math.cos(angle) + Math.sqrt(rod * rod - across * across);
}

/** x y z del codo del cigüeñal, que gira con el eje: visto desde arriba, contra el reloj. */
export const pinAt = (angle: number, { crank }: StrokeSize): readonly [number, number] => [
  crank * Math.cos(angle),
  -crank * Math.sin(angle),
];

/** Cuánto está abierta cada válvula, de 0 a 1. */
export function valvesAt(angle: number): { intake: number; exhaust: number } {
  const lift = Math.sin(inCycle(angle)) ** 2;
  const stroke = strokeAt(angle);
  return { intake: stroke === 0 ? lift : 0, exhaust: stroke === 3 ? lift : 0 };
}

/** Fuego en el cilindro, de 0 a 1: salta la chispa y se apaga mientras baja el pistón. */
export function flameAt(angle: number): number {
  if (strokeAt(angle) !== 2) return 0;
  return 1 - (inCycle(angle) - 2 * Math.PI) / Math.PI;
}
