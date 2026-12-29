import { NOTHING, SUBSTANCES, type Substance, type Totals } from '@/entities/substances';
import { ENTHALPY, equilibrate, GAS_ENTHALPY, type Equilibrium } from './equilibrium';

/** °C del laboratorio. */
export const ROOM = 20;
const BOILING = 100;
/** s que tarda en irse el calor de más de un agua que hierve en frío. */
const COLD_BOIL = 0.5;
/** kJ por litro y grado, y por litro evaporado. */
export const HEAT_CAPACITY = 4.18;
const VAPORIZATION = 2257;
/** mol/L de CO₂ a partir de los que se forman burbujas, y lo deprisa que escapa el resto (1/s). */
const GAS_SATURATION = 0.034;
const GAS_RATE = 1.5;

/**
 * Metales que reaccionan. `acid`: 1/s por cada mol/L de H⁺; `water`: 1/s con el agua sola, como
 * el sodio; `copper`: 1/s por cada mol/L de Cu²⁺, al que desplazan. `heat`: kJ por mol, la entalpía de
 * formación de su ion, cambiada de signo. El cobre no está: no reacciona con estos ácidos.
 */
const METALS = [
  {
    metal: 'magnesiumMetal',
    ion: 'magnesium',
    charge: 2,
    acid: 4,
    water: 0,
    copper: 2,
    heat: 466.9,
  },
  { metal: 'zincMetal', ion: 'zinc', charge: 2, acid: 0.4, water: 0, copper: 0.6, heat: 153.9 },
  {
    metal: 'lithiumMetal',
    ion: 'lithium',
    charge: 1,
    acid: 0,
    water: 0.08,
    copper: 0,
    heat: 278.5,
  },
  { metal: 'sodiumMetal', ion: 'sodium', charge: 1, acid: 0, water: 2, copper: 0, heat: 240.1 },
  {
    metal: 'potassiumMetal',
    ion: 'potassium',
    charge: 1,
    acid: 0,
    water: 8,
    copper: 0,
    heat: 252.4,
  },
  { metal: 'cesiumMetal', ion: 'cesium', charge: 1, acid: 0, water: 40, copper: 0, heat: 258.3 },
] as const;
/** kW que suelta un metal en el agua con los que el hidrógeno se prende, y con los que explota. */
const FLARES = 8;
const EXPLODES = 60;
/** kJ de cada mol de hidrógeno al arder. */
export const HYDROGEN_HEAT = 286;
/** Parte de la energía de una explosión que empuja: el resto es calor. */
const SHOVE = 0.2;
/** kJ por litro que lanzan fuera más de la mitad del líquido. */
const SPLASH = 5;
const ALKALIS = [
  { metal: 'lithiumMetal', symbol: 'Li' },
  { metal: 'sodiumMetal', symbol: 'Na' },
  { metal: 'potassiumMetal', symbol: 'K' },
  { metal: 'cesiumMetal', symbol: 'Cs' },
] as const;
/** kJ por mol que hace falta para formar Cu²⁺: el que se deposita como metal los devuelve. */
const COPPER_ION_HEAT = 64.8;

/** mol/L de una disolución corriente. */
const DILUTE = 0.1;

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
  /** mol/s de todas las burbujas, y las que son de hidrógeno; el resto, CO₂. */
  readonly gas: number;
  readonly hydrogen: number;
  readonly boiling: boolean;
  /** mol de sólido en el fondo, y los que son de metal. */
  readonly solid: number;
  readonly metal: number;
}

/** Contenido de un recipiente: cuánto hay de cada cosa y a qué temperatura. */
export class Mixture {
  private totals: Totals;
  private litres: number;
  private celsius = ROOM;
  /** Litros de disolución con indicador, uno por cada indicador. */
  private dyed: number[];
  private state!: Equilibrium;
  /** mol/s de gas, los de hidrógeno y L/s de vapor en el último paso. */
  gas = 0;
  hydrogen = 0;
  steam = 0;
  /** Metal alcalino que arde sobre el agua; null si ninguno. */
  flare: 'Li' | 'Na' | 'K' | 'Cs' | null = null;
  /** kJ con los que ha explotado en el último paso, y el metal; null si no lo ha hecho. */
  blast: { readonly energy: number; readonly metal: 'Li' | 'Na' | 'K' | 'Cs' } | null = null;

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
    const { litres, celsius, gas, hydrogen, metal, steam, state } = this;
    return {
      ph: state.ph,
      temperature: celsius,
      volume: litres,
      gas,
      hydrogen,
      boiling: steam > 0,
      solid: state.solid * litres + metal,
      metal,
    };
  }

  /** mol de metal sin disolver, en el fondo. */
  get metal(): number {
    const { totals } = this;
    const alkali = ALKALIS.reduce((sum, { metal }) => sum + totals[metal], 0);
    return totals.zincMetal + totals.magnesiumMetal + totals.copperMetal + alkali;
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

  /**
   * Echa `moles` de un sólido, o los que admita el líquido que hay. Devuelve los que han entrado:
   * ninguno si está seco o ya no se disuelve más.
   */
  dissolve({ content, solubility, solid }: Substance, moles: number): number {
    if (!solid || this.litres <= 0) return 0;
    const parts = KEYS.filter((key) => content[key]);
    const already = Math.min(...parts.map((key) => this.totals[key] / content[key]!));
    const added = Math.min(moles, solubility * this.litres - already);
    if (added <= 1e-9) return 0;
    // Lo que lleva dentro es lo que tendría ya disuelto, más el calor que da al disolverse.
    const own = equilibrate(combine((key) => (content[key] ?? 0) * DILUTE)).enthalpy / DILUTE;
    const before = this.state.enthalpy * this.litres + (own + solid.heat) * added;
    this.totals = combine((key) => this.totals[key] + (content[key] ?? 0) * added);
    this.settle();
    this.celsius += (before - this.state.enthalpy * this.litres) / (this.litres * HEAT_CAPACITY);
    return added;
  }

  /**
   * `heat`: kJ que recibe; si son negativos, los pierde. `air`: hay oxígeno con el que arder.
   * `boils`: °C a los que hierve; menos de 100 solo en una campana de vacío.
   */
  step(dt: number, heat: number, air = true, boils = BOILING): void {
    this.flare = null;
    this.blast = null;
    this.gas = 0;
    this.hydrogen = 0;
    this.steam = 0;
    if (this.litres <= 0) return;
    this.releaseGas(dt);
    this.ignite(air);
    this.react(dt);
    this.celsius += heat / (this.litres * HEAT_CAPACITY);
    if (this.celsius <= boils) return;
    // En vacío hierve el agua entera: el calor de más se va poco a poco, no en un paso.
    const share = boils < BOILING ? 1 - Math.exp(-dt / COLD_BOIL) : 1;
    const excess = (this.celsius - boils) * this.litres * HEAT_CAPACITY * share;
    this.celsius -= (this.celsius - boils) * share;
    // Las sales que quedarían secas no se simulan: siempre queda un fondo de líquido.
    const spare = Math.max(this.litres - this.capacity * 0.01, 0);
    const boiled = Math.min(excess / VAPORIZATION, spare);
    this.litres -= boiled;
    this.steam = boiled / dt;
    if (boiled > 0) this.settle();
  }

  /**
   * Un alcalino en el agua da calor tan deprisa que prende el hidrógeno que suelta; con bastante,
   * salta en pedazos y reacciona todo de golpe. Es cuestión de potencia: con poco, solo burbujea.
   */
  private ignite(air: boolean): void {
    let [power, strongest] = [0, 0];
    let [chemical, moles] = [0, 0];
    let symbol: (typeof ALKALIS)[number]['symbol'] = 'Na';
    for (const { metal, water, heat } of METALS) {
      const known = ALKALIS.find((alkali) => alkali.metal === metal);
      const pieces = this.totals[metal];
      if (!known || pieces <= 1e-9) continue;
      const own = pieces * (heat - ENTHALPY.hydroxide);
      power += own * water;
      chemical += own;
      moles += pieces;
      if (own * water > strongest) [strongest, symbol] = [own * water, known.symbol];
    }
    if (air && power > FLARES) this.flare = symbol;
    if (power < EXPLODES) return;
    const totals = { ...this.totals };
    for (const { metal, ion } of METALS) {
      if (!ALKALIS.some((alkali) => alkali.metal === metal)) continue;
      totals[ion] += totals[metal];
      totals[metal] = 0;
    }
    this.totals = totals;
    this.settle();
    const energy = SHOVE * (chemical + (air ? (moles / 2) * HYDROGEN_HEAT : 0));
    // Lo que no empuja se queda, en parte, calentando el agua.
    const kept = (chemical * (1 - SHOVE)) / (this.litres * HEAT_CAPACITY);
    this.celsius = Math.min(BOILING, this.celsius + kept);
    this.take(this.litres * (1 - Math.exp(-energy / (this.litres * SPLASH))));
    this.blast = { energy, metal: symbol };
  }

  /** Los metales se disuelven en los ácidos, o en el agua, soltando hidrógeno y calor. */
  private react(dt: number): void {
    for (const { metal, ion, charge, acid, water, copper, heat } of METALS) {
      const pieces = this.totals[metal];
      if (pieces <= 1e-9) continue;
      const proton = 10 ** -this.state.ph;
      const dissolved = pieces * (1 - Math.exp(-(acid * proton + water) * dt));
      // También desplaza al cobre disuelto, que se deposita como metal.
      const cupric = this.state.copper * this.litres;
      const plated = Math.min(
        cupric,
        (pieces - dissolved) * (1 - Math.exp(-copper * this.state.copper * dt)),
      );
      if (dissolved + plated <= 0) continue;
      const before = this.state.enthalpy * this.litres;
      const totals = { ...this.totals };
      totals[metal] -= dissolved + plated;
      totals[ion] += dissolved + plated;
      totals.copper -= plated;
      totals.copperMetal += plated;
      this.totals = totals;
      this.settle();
      const released = heat * (dissolved + plated) + COPPER_ION_HEAT * plated;
      const after = this.state.enthalpy * this.litres;
      this.celsius += (before - after + released) / (this.litres * HEAT_CAPACITY);
      // Cada mol de carga que deja el metal se lleva medio mol de H₂.
      const bubbles = (dissolved * charge) / 2 / dt;
      this.gas += bubbles;
      this.hydrogen += bubbles;
    }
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
    this.gas += moles / dt;
  }

  private settle(): void {
    const { litres, totals } = this;
    this.state = equilibrate(litres > 0 ? combine((key) => totals[key] / litres) : NOTHING);
  }
}
