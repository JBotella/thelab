/** Entradas y salidas de un microcontrolador, en el orden en que se numeran. */
export const INPUTS = ['E1', 'E2', 'E3', 'E4'] as const;
export const OUTPUTS = ['S1', 'S2', 'S3', 'S4'] as const;
export const SIGNALS = [...INPUTS, ...OUTPUTS] as const;
export type Signal = (typeof SIGNALS)[number];

/** Qué hace una salida según se cumplan o no sus condiciones. */
export const RULE_MODES = [
  { mode: 'off', label: 'Siempre apagada', timed: false },
  { mode: 'follow', label: 'Encendida mientras…', timed: false },
  { mode: 'blink', label: 'Parpadea mientras…', timed: true },
  { mode: 'toggle', label: 'Cambia cada vez que…', timed: false },
  { mode: 'delay', label: 'Se enciende con retraso si…', timed: true },
  { mode: 'hold', label: 'Se apaga con retraso si…', timed: true },
] as const;
export type RuleMode = (typeof RULE_MODES)[number]['mode'];

export interface Condition {
  readonly signal: Signal;
  /** Se cumple con la señal encendida, o apagada. */
  readonly on: boolean;
}

export interface Rule {
  readonly mode: RuleMode;
  /** Sin ninguna, se cumple siempre. */
  readonly conditions: readonly Condition[];
  /** Con varias condiciones: hacen falta todas, o basta una. */
  readonly match: 'all' | 'any';
  /** Duración del parpadeo, del retraso o del rato de más. */
  readonly seconds: number;
}

/** Una regla por salida. Datos puros: se guarda con el laboratorio. */
export type Program = readonly Rule[];

export const IDLE_RULE: Rule = { mode: 'off', conditions: [], match: 'all', seconds: 1 };
export const MAX_CONDITIONS = 6;
export const SECONDS_RANGE = [0.1, 3600] as const;

/** Recién puesto, repite cada entrada en su salida: ya hace algo y se ve cómo funciona. */
export const DEFAULT_PROGRAM: Program = INPUTS.map((signal) => ({
  ...IDLE_RULE,
  mode: 'follow',
  conditions: [{ signal, on: true }],
}));
