import type { Species } from '@/entities/biology/data';

/** °C entre los que crece la bacteria del intestino, y en los que va más deprisa. */
const [COLD, BEST, HOT] = [7, 39, 46];
/** s que tarda en duplicarse a esa temperatura. */
const FASTEST = 1200;

/**
 * Veces por segundo que se duplica una bacteria a esos °C: el modelo de temperaturas cardinales
 * (Rosso, 1993). Sube despacio con el calor y cae de golpe al pasarse.
 */
export function doublings(celsius: number): number {
  if (celsius <= COLD || celsius >= HOT) return 0;
  const top = (celsius - HOT) * (celsius - COLD) ** 2;
  const bottom =
    (BEST - COLD) * ((BEST - COLD) * (celsius - BEST) - (BEST - HOT) * (BEST + COLD - 2 * celsius));
  return Math.max(0, top / bottom) / FASTEST;
}

/** Bacterias después de un rato: se duplican hasta que se acaba la comida. */
export function multiply(count: number, most: number, rate: number, seconds: number): number {
  if (count <= 0) return 0;
  const grown = Math.exp(Math.min(700, rate * Math.LN2 * seconds));
  return most / (1 + (most / count - 1) / grown);
}

/** Burbujas de oxígeno por minuto de una ramita de elodea con esa luz, de 0 a 1. */
export function photosynthesis(light: number, celsius: number, carbon: number): number {
  // Cada cosa que falta frena a las demás: la luz, el CO₂ y el calor justo.
  const lit = light / (light + 0.25);
  const fed = carbon / (carbon + 0.3);
  const warm = Math.max(0, 1 - ((celsius - 28) / 22) ** 2);
  return 75 * lit * fed * warm;
}

export interface Growth {
  readonly days: number;
  /** m */
  readonly height: number;
  /** De 0 a 1: lo verde que está, lo gordo de su tallo y lo que ha crecido de lo que puede. */
  readonly green: number;
  readonly thick: number;
  readonly grown: number;
  readonly alive: boolean;
}

/** Días que vive una semilla con lo que lleva dentro. */
const RESERVES = 14;

/**
 * Cómo está una planta tantos días después de sembrarla. `light`: horas de luz al día; `water`: de
 * 0 a 1. A oscuras se estira buscando la luz, pálida y fina, hasta que se le acaba la semilla.
 */
export function grow(species: Species, days: number, light: number, water: number): Growth {
  const { tall, days: full } = species;
  const sprouted = Math.max(0, days - 4);
  if (water < 0.05) return { days, height: 0, green: 0, thick: 0, grown: 0, alive: days < 30 };
  const lit = Math.min(1, light / 12);
  // Ni seca ni ahogada.
  const drink = Math.max(0.1, 1 - ((water - 0.55) / 0.55) ** 2);
  const pace = lit * drink;
  const own = 1 / (1 + Math.exp(-((sprouted * pace) / full - 0.45) * 9)) - 0.0172;
  const stretched = 0.32 * (1 - lit) * (1 - Math.exp(-sprouted / 6)) * Math.min(tall, 0.6);
  const starved = lit < 0.12 && days > RESERVES;
  return {
    days,
    height: sprouted > 0 ? Math.max(0.004, Math.max(0, own) * tall + stretched) : 0,
    green: starved ? 0 : 0.1 + 0.9 * Math.min(1, lit * 2),
    thick: 0.35 + 0.65 * lit,
    grown: Math.max(0, Math.min(1, own)),
    alive: !starved,
  };
}
