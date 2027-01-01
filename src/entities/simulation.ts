import type { Vec3 } from '@/core/math';
import type { Place } from './place';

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
  /** m/s. Sopla en el patio, y en la nave solo por la persiana abierta. */
  readonly wind: number;
  /** Cuánto cambia el viento de fuerza y de dirección, de 0 a 1. 0: sopla siempre igual. */
  readonly gusts: number;
  /** W/m² que llegan del sol, alto y sin nubes, a lo que lo mira de frente. 0: es de noche. */
  readonly sun: number;
  /** Hora del día, de 0 a 24: mueve el sol. */
  readonly hour: number;
  /** s que pasan en el cielo por cada uno de los de verdad. 0: siempre es la misma hora. */
  readonly pace: number;
  /** Dónde está el laboratorio; null, en ningún sitio: el sol hace siempre el mismo camino. */
  readonly place: Place | null;
  /** Como «2026-06-21». Solo cuenta si está en algún sitio. */
  readonly date: string;
  /** Parte del cielo cubierta, de 0 a 1. */
  readonly clouds: number;
  /** mm/h */
  readonly rain: number;
  /** Luces encendidas o apagadas a mano. Si no se han tocado: dentro, encendidas, menos en el planetario y en las salas a oscuras; fuera, al anochecer. */
  readonly lights: Lights;
}

export const LIGHT_ZONES = {
  hall: 'Nave',
  electronics: 'Electrónica',
  chemistry: 'Química',
  physics: 'Física',
  storage: 'Almacén',
  upper: 'Segunda planta',
  basement: 'Sótano',
  dome: 'Planetario',
  annex: 'Grandes ensayos',
  fields: 'Campos y partículas',
  darkrooms: 'Salas a oscuras',
  observatory: 'Astronomía',
  tunnel: 'Túnel de viento',
  yard: 'Patio',
} as const;
export type LightZone = keyof typeof LIGHT_ZONES;
export type Lights = Readonly<Partial<Record<LightZone, boolean>>>;
export const lightZones = Object.keys(LIGHT_ZONES) as LightZone[];

export const isLightOn = (lights: Lights, zone: LightZone, dark: boolean): boolean =>
  lights[zone] ?? (zone === 'yard' ? dark : zone !== 'dome' && zone !== 'darkrooms');

/** Condiciones normales: al nivel del mar, a 20 °C. */
export const NORMAL_CONDITIONS = {
  gravity: [0, -9.81, 0],
  air: 1.2,
  friction: 1,
  temperature: 20,
  wind: 0,
  gusts: 0,
  sun: 1000,
  hour: 12,
  pace: 0,
  place: null,
  date: '2026-06-21',
  clouds: 0,
  rain: 0,
  lights: {},
} as const satisfies SimulationRules;

/** Tiempos ya hechos, para no mover los mandos uno a uno. */
export const WEATHERS = [
  { name: 'Despejado', rules: { hour: 12, clouds: 0, rain: 0, wind: 0, gusts: 0 } },
  { name: 'Brisa', rules: { hour: 12, clouds: 0.3, rain: 0, wind: 6, gusts: 0.5 } },
  { name: 'Nublado', rules: { hour: 12, clouds: 0.9, rain: 0, wind: 3, gusts: 0.3 } },
  { name: 'Lluvia', rules: { hour: 12, clouds: 1, rain: 8, wind: 5, gusts: 0.5 } },
  { name: 'Temporal', rules: { hour: 12, clouds: 1, rain: 40, wind: 18, gusts: 0.8 } },
  { name: 'Atardecer', rules: { hour: 18.5, clouds: 0.2, rain: 0, wind: 2, gusts: 0.3 } },
  { name: 'Noche', rules: { hour: 23, clouds: 0, rain: 0, wind: 0, gusts: 0 } },
] as const satisfies readonly { name: string; rules: Partial<SimulationRules> }[];

export const rulesOf = (simulation: Partial<SimulationRules>): SimulationRules => ({
  ...NORMAL_CONDITIONS,
  ...simulation,
});

/** Lugares con sus reglas, para empezar desde ellos. */
export const PLACES = [
  {
    name: 'Tierra',
    rules: { gravity: [0, -9.81, 0], air: 1.2, friction: 1, temperature: 20, wind: 0, sun: 1000 },
  },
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
] as const satisfies readonly { name: string; rules: Partial<SimulationRules> }[];

/** Límites de lo que se puede elegir. */
export const RULE_LIMITS = {
  gravity: [0, 30],
  air: [0, 5],
  friction: [0, 3],
  // El agua no se congela en el laboratorio: solo se calienta, se enfría y hierve.
  temperature: [0, 50],
  wind: [0, 25],
  gusts: [0, 1],
  sun: [0, 1400],
  hour: [0, 24],
  pace: [0, 7200],
  clouds: [0, 1],
  rain: [0, 50],
} as const;
