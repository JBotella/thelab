import type { Isotope } from '@/entities/quantum/data';

/** Azar que siempre sale igual con la misma semilla: así una prueba se puede repetir. */
export class Dice {
  constructor(private seed: number) {}

  /** De 0 a 1, sin llegar. */
  next(): number {
    this.seed = (this.seed * 48_271) % 2_147_483_647;
    return this.seed / 2_147_483_647;
  }

  /** Cuántas veces ocurre algo que de media ocurre `mean` (Poisson). */
  poisson(mean: number): number {
    if (mean <= 0) return 0;
    if (mean > 30) {
      // Con muchas, una campana.
      const bell = Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(2 * Math.PI * this.next());
      return Math.max(0, Math.round(mean + Math.sqrt(mean) * bell));
    }
    const limit = Math.exp(-mean);
    let [count, product] = [0, this.next()];
    while (product > limit) {
      count++;
      product *= this.next();
    }
    return count;
  }
}

/** Parte de los rayos que cruza tantos g/cm² de materia. */
export function crosses({ stops, reach }: Isotope, grams: number): number {
  return grams > reach ? 0 : Math.exp(-stops * grams);
}

/** Parte que queda sin desintegrarse. */
export const remains = ({ halfLife }: Isotope, seconds: number): number =>
  halfLife === Infinity ? 1 : 0.5 ** (seconds / halfLife);

/** eV de cada grano de luz de esa longitud de onda, en nm. */
export const photonEnergy = (nanometres: number): number => 1239.84 / nanometres;

/**
 * Luz que llega a cada sitio de la pantalla, de 0 a 1, tras dos rendijas. `x` y la pantalla en m;
 * `gap` y `width`, en m. Si se mira por cuál pasa cada una, dejan de interferir.
 */
export function slitPattern(
  x: number,
  { gap, width, wave, away }: { gap: number; width: number; wave: number; away: number },
  watched: boolean,
): number {
  const slope = x / Math.hypot(x, away);
  const spread = (Math.PI * width * slope) / wave;
  const envelope = Math.abs(spread) < 1e-9 ? 1 : (Math.sin(spread) / spread) ** 2;
  return envelope * (watched ? 0.5 : Math.cos((Math.PI * gap * slope) / wave) ** 2);
}

/** Color con el que se ve una luz de esos nm; la que no se ve, en violeta apagado. */
export function lightColor(nanometres: number): string {
  if (nanometres < 380) return '#7a5cff';
  if (nanometres > 700) return '#5a0f0f';
  const hue = 270 - ((nanometres - 380) / (650 - 380)) * 270;
  return `hsl(${Math.max(0, hue)} 100% 58%)`;
}
