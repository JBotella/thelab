const isDigit = (character: string | undefined) =>
  character !== undefined && character >= '0' && character <= '9';

export interface SteppedNumber {
  readonly text: string;
  /** Posición de la cifra que cambia, para resaltarla. */
  readonly digit: number;
}

/**
 * Sube o baja en uno la cifra que hay a la izquierda del cursor: en «2.35», con el cursor tras el
 * 3, suma o resta 0,1. Conserva los decimales escritos para que la cifra no cambie de sitio.
 */
export function stepNumber(
  written: string,
  caret: number,
  direction: 1 | -1,
  { min = -Infinity, max = Infinity }: { min?: number; max?: number } = {},
): SteppedNumber | null {
  const text = written.trim().replace(',', '.');
  const value = Number(text);
  if (!text || !Number.isFinite(value)) return null;
  // Al principio, o justo detrás del signo o de la coma, cuenta la cifra siguiente.
  let digit = Math.min(caret, text.length) - 1;
  while (digit < text.length && !isDigit(text[digit])) digit++;
  if (digit === text.length) return null;

  const point = text.includes('.') ? text.indexOf('.') : text.length;
  const decimals = Math.max(0, text.length - point - 1);
  const power = digit < point ? point - digit - 1 : point - digit;
  const stepped = Math.min(max, Math.max(min, value + direction * 10 ** power));
  const result = stepped.toFixed(decimals);

  const newPoint = result.length - (decimals > 0 ? decimals + 1 : 0);
  const moved = digit < point ? newPoint - power - 1 : newPoint - power;
  // Al bajar de 10 a 9 desaparece la primera cifra: pasa a ser la siguiente.
  return { text: result, digit: Math.max(moved, result.startsWith('-') ? 1 : 0) };
}
