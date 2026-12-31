import { getMaterial, type MaterialId } from './catalog';

/** Cómo se calienta un material, y cómo lo ve un termómetro de infrarrojos. */
export interface Thermal {
  /** W/(m·K) */
  readonly conductivity: number;
  /** J/(kg·K) */
  readonly heat: number;
  /** Parte de la luz visible que se queda. */
  readonly absorbs: number;
  /** De 0 a 1, lo que irradia por estar caliente: el metal pulido, muy poco. */
  readonly emissivity: number;
  /** °C de los que no pasa: se funde o se descompone. */
  readonly limit: number;
  /** Si lo que hace a esos °C es fundirse: J/kg que cuesta, y °C a los que herviría. */
  readonly fusion?: { readonly latent: number; readonly boils: number };
  /** °C a los que está al sacarlo, si no es a los del laboratorio. */
  readonly starts?: number;
}

const row = (
  conductivity: number,
  heat: number,
  absorbs: number,
  emissivity: number,
  limit: number,
): Thermal => ({ conductivity, heat, absorbs, emissivity, limit });

const melting = (thermal: Thermal, latent: number, boils: number): Thermal => ({
  ...thermal,
  fusion: { latent, boils },
});

const TABLE: Partial<Record<MaterialId, Thermal>> = {
  steel: melting(row(50, 490, 0.4, 0.3, 1500), 247e3, 2860),
  aluminium: melting(row(205, 900, 0.1, 0.1, 660), 397e3, 2470),
  copper: melting(row(400, 385, 0.35, 0.1, 1085), 205e3, 2560),
  tin: melting(row(67, 228, 0.3, 0.1, 232), 59e3, 2600),
  lead: melting(row(35, 129, 0.45, 0.3, 327), 23e3, 1749),
  gold: melting(row(318, 129, 0.4, 0.05, 1064), 63e3, 2856),
  zinc: melting(row(116, 388, 0.45, 0.15, 420), 112e3, 907),
  // Una aleación se funde antes que el metal del que más lleva.
  bronze: melting(row(60, 380, 0.4, 0.15, 950), 190e3, 2300),
  brass: melting(row(110, 380, 0.4, 0.12, 920), 180e3, 1100),
  solder: melting(row(50, 170, 0.35, 0.15, 188), 40e3, 1800),
  'rose-gold': melting(row(240, 170, 0.4, 0.08, 905), 90e3, 2700),
  ice: { ...melting(row(2.2, 2100, 0.05, 0.97, 0), 334e3, 100), starts: -10 },
  ceramic: row(3, 900, 0.5, 0.9, 1800),
  wood: row(0.15, 1700, 0.7, 0.9, 1100),
  cardboard: row(0.07, 1400, 0.7, 0.9, 1100),
  paper: row(0.05, 1400, 0.4, 0.93, 1100),
  foam: row(0.035, 1400, 0.3, 0.9, 1100),
  latex: row(0.15, 1900, 0.7, 0.92, 350),
  'ballistic-gel': row(0.2, 2000, 0.6, 0.94, 350),
  acrylic: row(0.2, 1470, 0.02, 0.94, 350),
  glass: row(1, 840, 0.02, 0.92, 1000),
  'flint-glass': row(0.8, 500, 0.02, 0.92, 1000),
  mirror: row(1, 840, 0.05, 0.9, 1000),
  'circuit-board': row(0.3, 1100, 0.7, 0.9, 400),
  silicon: row(150, 700, 0.65, 0.7, 1414),
  'plastic-white': row(0.2, 1400, 0.3, 0.95, 350),
  rubber: row(0.16, 1500, 0.95, 0.95, 350),
  concrete: row(1.5, 880, 0.6, 0.94, 1500),
};
/** El del plástico corriente. */
const COMMON = row(0.2, 1400, 0.8, 0.95, 350);

export const thermalOf = (id: string): Thermal => TABLE[id as MaterialId] ?? COMMON;

/** m de radio de la mancha para la que se da la resistencia térmica. */
export const SPOT = 0.002;

/** °C que sube el centro de una mancha de ese radio por cada vatio, y s que tarda en notarlo. */
export function spotHeating(id: string): { readonly resistance: number; readonly inertia: number } {
  const { burns, physical } = getMaterial(id);
  if (burns) return burns;
  const { conductivity, heat } = thermalOf(id);
  const spread = conductivity / (physical.density * heat);
  return {
    resistance: 1 / (Math.PI * conductivity * SPOT),
    inertia: Math.min(5, Math.max(0.05, SPOT ** 2 / spread)),
  };
}
