import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { evaluate, unitOf, type AngleMode, type Outcome } from '@/systems/calculator/evaluate';
import { formatOutcome } from '@/systems/calculator/format';
import { magnitudeOf, MAGNITUDES } from '@/systems/calculator/magnitudes';
import type { Quantity } from '@/systems/calculator/units';

/** Una cuenta hecha: lo que se escribió, lo que se leyó y la cantidad, para seguir con ella. */
export interface Entry {
  readonly source: string;
  readonly shown: string;
  readonly quantity: Quantity;
}
export type CalculatorTab = 'sums' | 'units' | 'constants';

interface CalculatorState {
  readonly tab: CalculatorTab;
  readonly mode: AngleMode;
  /** Lo que se está escribiendo. */
  readonly draft: string;
  /** Las últimas, la más nueva al final. */
  readonly history: readonly Entry[];
  readonly magnitude: string;
  /** En el conversor: lo que se convierte y su unidad. */
  readonly amount: string;
  readonly unit: string;
  /** px desde la esquina de arriba a la izquierda; null, en su sitio. */
  readonly place: { readonly x: number; readonly y: number } | null;
}

const KEPT = 30;

export const useCalculator = create<CalculatorState>()(
  persist(
    (): CalculatorState => ({
      tab: 'sums',
      mode: 'deg',
      draft: '',
      history: [],
      magnitude: MAGNITUDES[0]!.name,
      amount: '1',
      unit: MAGNITUDES[0]!.units[0]![0],
      place: null,
    }),
    { name: 'the-lab/calculator', version: 1 },
  ),
);
const { getState, setState } = useCalculator;

export type Attempt =
  | { readonly outcome: Outcome; readonly error: null }
  | { readonly outcome: null; readonly error: string };

export function attempt(
  source: string,
  { mode, history }: Pick<CalculatorState, 'mode' | 'history'>,
): Attempt {
  try {
    const answer = history.at(-1)?.quantity ?? null;
    return { outcome: evaluate(source, { mode, answer }), error: null };
  } catch (error) {
    return { outcome: null, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Hace la cuenta y la apunta; si está mal, dice por qué. */
export function solve(): string | null {
  const state = getState();
  const source = state.draft.trim();
  if (!source) return null;
  const { outcome, error } = attempt(source, state);
  if (!outcome) return error;
  // Lo que se sigue usando es una cantidad ya hecha.
  const { value, dims } = outcome.quantity;
  const entry = { source, shown: formatOutcome(outcome, state.mode), quantity: { value, dims } };
  setState({ draft: '', history: [...state.history, entry].slice(-KEPT) });
  return null;
}

export const clearHistory = () => setState({ history: [] });
export const toggleAngle = () => setState(({ mode }) => ({ mode: mode === 'deg' ? 'rad' : 'deg' }));

export function chooseMagnitude(name: string): void {
  const found = MAGNITUDES.find((one) => one.name === name);
  if (found) setState({ magnitude: name, unit: found.units[0]![0] });
}

/** Lleva una cuenta hecha al conversor, en la unidad del SI de lo que mide. */
export function toConverter({ quantity }: Entry): void {
  const found = magnitudeOf(quantity.dims);
  if (!found) return;
  const [symbol] = found.units[0]!;
  const amount = String(quantity.value / unitOf(symbol).value).replace('.', ',');
  setState({ tab: 'units', magnitude: found.name, unit: symbol, amount });
}
