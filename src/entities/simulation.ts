import type { Vec3 } from '@/core/math';

/**
 * Reglas físicas de un laboratorio. Se guardan con él: un laboratorio en la Luna sigue en la Luna
 * al volver a abrirlo. Las que faltan son las de un laboratorio en la Tierra.
 */
export interface SimulationRules {
  /** m/s² */
  readonly gravity: Vec3;
  /** Densidad del aire, en kg/m³. 0: vacío. */
  readonly air: number;
  /** Veces el rozamiento de cada material. */
  readonly friction: number;
  /** °C del laboratorio, a la que están y hacia la que se enfrían los líquidos. */
  readonly temperature: number;
  /** m/s. Sopla en todas partes, también dentro de la nave, de la persiana al fondo. */
  readonly wind: number;
  /** W/m² que llegan del sol a lo que lo mira de frente. 0: es de noche. */
  readonly sun: number;
}

/** Condiciones normales: al nivel del mar, a 20 °C. */
export const NORMAL_CONDITIONS = {
  gravity: [0, -9.81, 0],
  air: 1.2,
  friction: 1,
  temperature: 20,
  wind: 0,
  sun: 1000,
} as const satisfies SimulationRules;

export const rulesOf = (simulation: Partial<SimulationRules>): SimulationRules => ({
  ...NORMAL_CONDITIONS,
  ...simulation,
});

/** Lugares con sus reglas, para empezar desde ellos. */
export const PLACES = [
  { name: 'Tierra', rules: NORMAL_CONDITIONS },
  {
    name: 'Luna',
    rules: { gravity: [0, -1.62, 0], air: 0, friction: 1, temperature: 20, wind: 0, sun: 1361 },
  },
  {
    name: 'Marte',
    rules: { gravity: [0, -3.72, 0], air: 0.02, friction: 1, temperature: 20, wind: 0, sun: 590 },
  },
  {
    name: 'Júpiter',
    rules: { gravity: [0, -24.79, 0], air: 0.16, friction: 1, temperature: 20, wind: 0, sun: 50 },
  },
  {
    name: 'Espacio',
    rules: { gravity: [0, 0, 0], air: 0, friction: 1, temperature: 20, wind: 0, sun: 1361 },
  },
] as const satisfies readonly { name: string; rules: SimulationRules }[];

/** Límites de lo que se puede elegir. */
export const RULE_LIMITS = {
  gravity: [0, 30],
  air: [0, 5],
  friction: [0, 3],
  // El agua no se congela en el laboratorio: solo se calienta, se enfría y hierve.
  temperature: [0, 50],
  wind: [0, 25],
  sun: [0, 1400],
} as const;
