import { NOTHING, SUBSTANCES, type Totals } from '@/entities/substances';
import { equilibrate, GAS_ENTHALPY, type Equilibrium } from './equilibrium';

/** °C del laboratorio. */
export const ROOM = 20;
const BOILING = 100;
/** kJ por litro y grado, y por litro evaporado. */
const HEAT_CAPACITY = 4.18;
const VAPORIZATION = 2257;
/** mol/L de CO₂ a partir de los que se forman burbujas, y lo deprisa que escapa el resto (1/s). */
const GAS_SATURATION = 0.034;
const GAS_RATE = 1.5;

const KEYS = Object.keys(NOTHING) as (keyof Totals)[];
const combine = (of: (key: keyof Totals) => number) =>
  Object.fromEntries(KEYS.map((key) => [key, of(key)])) as unknown as Totals;

/** Líquido que pasa de un sitio a otro. */
export interface Portion {
  /** L */
  readonly volume: number;
  /** mol */
  readonly totals: Totals;
  /** °C */
  readonly temperature: number;
  /** kJ, respecto al origen de las entalpías. */
  readonly enthalpy: number;
  /** De 0 a 1: cuánto lleva de cada indicador, respecto a una dosis normal. */
  readonly indicators: readonly number[];
}

export const waterPortion = (volume: number): Portion => ({
  volume,
  totals: NOTHING,
  temperature: ROOM,
  enthalpy: 0,
  indicators: [],
});

export interface MixtureReading {
  readonly ph: number;
  /** °C */
  readonly temperature: number;
  /** L */
  readonly volume: number;
  /** mol/s de CO₂. */
  readonly gas: number;
  readonly boiling: boolean;
  /** mol de sólido en el fondo. */
  readonly solid: number;
}

/** Contenido de un recipiente: cuánto hay de cada cosa y a qué temperatura. */
export class Mixture {
  private totals: Totals;
  private litres: number;
  private celsius = ROOM;
  /** Litros de disolución con indicador, uno por cada indicador. */
  private dyed: number[];
  private state!: Equilibrium;
  /** mol/s de CO₂ y L/s de vapor en el último paso. */
  gas = 0;
  steam = 0;

  constructor(
    /** L */
    readonly capacity: number,
    volume: number,
    substance: number,
    concentration: number,
    indicator: number,
  ) {
    const { content, solubility } = SUBSTANCES[substance] ?? SUBSTANCES[0]!;
    const moles = Math.min(concentration, solubility) * volume;
    this.litres = volume;
    this.totals = combine((key) => (content[key] ?? 0) * moles);
    this.dyed = [0, 1, 2].map((id) => (id > 0 && id === indicator ? volume : 0));
    this.settle();
  }

  /** Empieza a esta temperatura, en °C: la del laboratorio. */
  settleAt(celsius: number): void {
    this.celsius = celsius;
  }

  get volume(): number {
    return this.litres;
  }

  get level(): number {
    return this.litres / this.capacity;
  }

  get temperature(): number {
    return this.celsius;
  }

  /** Vacío no tiene pH; se da el del agua. */
  get equilibrium(): Equilibrium {
    return this.state;
  }

  /** Cantidad de cada indicador, de 0 a 1. */
  get indicators(): number[] {
    return this.dyed.map((litres) => (this.litres > 0 ? Math.min(litres / this.litres, 1) : 0));
  }

  get reading(): MixtureReading {
    const { litres, celsius, gas, steam, state } = this;
    return {
      ph: state.ph,
      temperature: celsius,
      volume: litres,
      gas,
      boiling: steam > 0,
      solid: state.solid * litres,
    };
  }

  /** mol de cada cosa. */
  get contents(): Totals {
    return this.totals;
  }

  /** Saca como mucho `litres`. Lo que sale es igual que lo que queda. */
  take(litres: number): Portion {
    const volume = Math.min(Math.max(litres, 0), this.litres);
    const share = this.litres > 0 ? volume / this.litres : 0;
    const portion: Portion = {
      volume,
      totals: combine((key) => this.totals[key] * share),
      temperature: this.celsius,
      enthalpy: this.state.enthalpy * volume,
      indicators: this.indicators,
    };
    this.totals = combine((key) => this.totals[key] * (1 - share));
    this.dyed = this.dyed.map((dyed) => dyed * (1 - share));
    this.litres -= volume;
    return portion;
  }

  /** Lo mezcla todo al instante. Lo que no cabe se derrama, ya mezclado. */
  add({ volume, totals, temperature, enthalpy, indicators }: Portion): void {
    if (volume <= 0) return;
    const before = this.state.enthalpy * this.litres + enthalpy;
    const litres = this.litres + volume;
    this.celsius = (this.celsius * this.litres + temperature * volume) / litres;
    this.totals = combine((key) => this.totals[key] + totals[key]);
    this.dyed = this.dyed.map((dyed, i) => dyed + (indicators[i] ?? 0) * volume);
    this.litres = litres;
    this.settle();
    // La energía que pierden las sustancias al reaccionar calienta el agua.
    this.celsius += (before - this.state.enthalpy * litres) / (litres * HEAT_CAPACITY);
    if (litres > this.capacity) this.take(litres - this.capacity);
  }

  /** `heat`: kJ que recibe; si son negativos, los pierde. */
  step(dt: number, heat: number): void {
    this.gas = 0;
    this.steam = 0;
    if (this.litres <= 0) return;
    this.releaseGas(dt);
    this.celsius += heat / (this.litres * HEAT_CAPACITY);
    if (this.celsius <= BOILING) return;
    const excess = (this.celsius - BOILING) * this.litres * HEAT_CAPACITY;
    this.celsius = BOILING;
    // Las sales que quedarían secas no se simulan: siempre queda un fondo de líquido.
    const spare = Math.max(this.litres - this.capacity * 0.01, 0);
    const boiled = Math.min(excess / VAPORIZATION, spare);
    this.litres -= boiled;
    this.steam = boiled / dt;
    if (boiled > 0) this.settle();
  }

  private releaseGas(dt: number): void {
    const excess = this.state.dissolvedGas - GAS_SATURATION;
    if (excess <= 0) return;
    const moles = excess * this.litres * (1 - Math.exp(-GAS_RATE * dt));
    const before = this.state.enthalpy * this.litres;
    this.totals = { ...this.totals, carbonate: this.totals.carbonate - moles };
    this.settle();
    const after = this.state.enthalpy * this.litres + moles * GAS_ENTHALPY;
    this.celsius += (before - after) / (this.litres * HEAT_CAPACITY);
    this.gas = moles / dt;
  }

  private settle(): void {
    const { litres, totals } = this;
    this.state = equilibrate(litres > 0 ? combine((key) => totals[key] / litres) : NOTHING);
  }
}
