import { INKS, METAL_CELLS, SALTS } from '@/entities/separation/data';
import {
  boilMixture,
  ethanolVolume,
  FARADAY,
  soluble,
  waterVolume,
} from '@/systems/chemistry/separation';
import { R, KELVIN } from '@/systems/gases/pressure';
import { Apparatus, type ApparatusReading, type ModelOf, type Surroundings } from './types';

/** Cuántas veces más deprisa va lo lento: con su mando a cero, a ritmo real. */
export const paceOf = (world: Surroundings, { entity }: Apparatus) =>
  Math.max(1, world.controlOf(entity));
export const shownPace = (pace: number) =>
  pace > 1 ? `Acelerado ×${pace.toLocaleString('es')}` : 'A ritmo real';

/** Minutos, horas o días, según haga falta. */
export function clock(seconds: number): string {
  if (seconds < 90) return `${Math.round(seconds)} s`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} min`;
  if (seconds < 172_800) return `${(seconds / 3600).toFixed(1).replace('.', ',')} h`;
  return `${(seconds / 86_400).toFixed(1).replace('.', ',')} días`;
}

/** Cuba de electrólisis: la corriente rompe el agua, o lleva el cobre de una placa a la otra. */
export class Electrolysis extends Apparatus<ModelOf<'electrolysis'>> {
  /** C que han pasado. */
  private charge = 0;
  private current = 0;
  private celsius = 20;
  private pressure = 101_325;
  private pace = 1;

  step(dt: number, world: Surroundings): void {
    this.pace = paceOf(world, this);
    this.celsius = world.rules.temperature;
    this.pressure = Math.max(world.pressureAt(world.poseOf(this.entity).position), 1000);
    this.current = Math.max(0, world.readingOf(this.entity.id)?.current ?? 0);
    this.charge += this.current * dt * this.pace;
    // Cuando el agua del tubo se acaba, ya no toca la placa.
    if (this.model.liquid === 'water')
      this.charge = Math.min(this.charge, (this.full * 2 * FARADAY) / this.molar);
  }

  /** mL que caben en cada tubo. */
  private get full(): number {
    return this.model.tube;
  }
  /** mL que ocupa un mol de gas. */
  private get molar(): number {
    return ((R * (this.celsius + KELVIN)) / this.pressure) * 1e6;
  }

  /** mL de cada gas. */
  get hydrogen(): number {
    return this.model.liquid === 'water' ? (this.charge / (2 * FARADAY)) * this.molar : 0;
  }
  get oxygen(): number {
    return this.hydrogen / 2;
  }
  /** g de cobre que han cambiado de placa. */
  get copper(): number {
    return this.model.liquid === 'copper' ? (this.charge / (2 * FARADAY)) * 63.5 : 0;
  }
  get bubbling(): number {
    return this.model.liquid === 'water' && this.hydrogen < this.full ? this.current : 0;
  }

  get reading(): ApparatusReading {
    const { hydrogen, oxygen, copper, charge, current } = this;
    const made =
      this.model.liquid === 'water'
        ? [
            { key: 'hydrogen', label: 'Hidrógeno', value: hydrogen, unit: 'mL' },
            { key: 'oxygen', label: 'Oxígeno', value: oxygen, unit: 'mL' },
          ]
        : [{ key: 'copper', label: 'Cobre depositado', value: copper * 1000, unit: 'mg' }];
    const status =
      hydrogen >= this.full * 0.999
        ? 'Tubo lleno'
        : current > 1e-4
          ? shownPace(this.pace)
          : 'No pasa corriente: hacen falta más de 1,8 V';
    return {
      quantities: [...made, { key: 'charge', label: 'Carga', value: charge, unit: 'C' }],
      status,
    };
  }
}

/** Pila de dos placas: la da la diferencia entre sus metales. */
export class HomemadeCell extends Apparatus<ModelOf<'cell'>> {
  private voltage: number | null = null;
  private current = 0;
  private charge = 0;

  step(dt: number, world: Surroundings): void {
    const now = world.readingOf(this.entity.id);
    this.voltage = now?.voltage ?? null;
    this.current = Math.abs(now?.current ?? 0);
    this.charge += this.current * dt;
  }

  get reading(): ApparatusReading {
    const [first, second] = [METAL_CELLS[this.model.left]!, METAL_CELLS[this.model.right]!];
    const eaten = first.potential < second.potential ? first : second;
    const own = Math.abs(first.potential - second.potential);
    return {
      quantities: [
        { key: 'voltage', label: 'Tensión', value: Math.abs(this.voltage ?? own), unit: 'V' },
        { key: 'current', label: 'Corriente', value: this.current * 1000, unit: 'mA' },
        {
          key: 'eaten',
          label: `${eaten.name} gastado`,
          value: ((this.charge * eaten.mass) / (eaten.charge * FARADAY)) * 1000,
          unit: 'mg',
        },
      ],
      ...(own === 0 ? { status: 'Dos metales iguales no hacen una pila' } : {}),
    };
  }
}

/** J/mol para evaporar, J/(mol·K) de cada líquido y W/K que pierde el matraz. */
const VAPORIZE = 40_000;
const ETHANOL_HEAT = 112;
const WATER_HEAT = 75.3;
const LOSS = 0.35;

/** Destilador: hierve la mezcla y vuelve a hacer líquido su vapor en otro vaso. */
export class Still extends Apparatus<ModelOf<'still'>> {
  private ethanol = 0;
  private water = 0;
  private celsius: number | null = null;
  /** Lo que ha caído en el otro vaso, en moles. */
  private caught = { ethanol: 0, water: 0 };
  private pace = 1;
  /** °C del vapor. */
  private vapour: number | null = null;
  private history: (readonly [number, number])[] = [];
  /** mol/s */
  boiling = 0;

  private start(world: Surroundings): void {
    const { millilitres, strength } = this.model;
    this.ethanol = (millilitres * strength * 0.789) / 46.07;
    this.water = (millilitres * (1 - strength)) / 18.02;
    this.celsius = world.rules.temperature;
  }

  /** mL que quedan en el matraz, y los que han salido. */
  get left(): number {
    return ethanolVolume(this.ethanol) + waterVolume(this.water);
  }
  get out(): number {
    return ethanolVolume(this.caught.ethanol) + waterVolume(this.caught.water);
  }

  step(dt: number, world: Surroundings): void {
    if (this.celsius === null) this.start(world);
    this.boiling = 0;
    if (!world.isActive(this.entity.id)) return;
    this.pace = paceOf(world, this);
    const pressure = Math.max(5000, world.pressureAt(world.poseOf(this.entity).position));
    let rest = dt * this.pace;
    while (rest > 1e-9) {
      const part = Math.min(rest, 0.25);
      rest -= part;
      this.advance(part, pressure, world.rules.temperature);
    }
  }

  private advance(dt: number, pressure: number, room: number): void {
    const moles = this.ethanol + this.water;
    // Con el matraz casi seco, el calentador se apaga solo.
    if (this.left < this.model.millilitres * 0.04) {
      this.celsius! += (room - this.celsius!) * Math.min(1, dt * 0.004);
      return;
    }
    const { celsius: boils, vapour } = boilMixture(this.ethanol / moles, pressure);
    const capacity = this.ethanol * ETHANOL_HEAT + this.water * WATER_HEAT;
    const heat = (this.model.power - LOSS * (this.celsius! - room)) * dt;
    const next = this.celsius! + heat / capacity;
    if (next < boils) {
      this.celsius = next;
      return;
    }
    const gone = Math.min(((next - boils) * capacity) / VAPORIZE, moles * 0.2);
    this.celsius = boils;
    this.vapour = boils;
    this.boiling = gone / dt;
    const alcohol = Math.min(gone * vapour, this.ethanol);
    const water = Math.min(gone - alcohol, this.water);
    this.ethanol -= alcohol;
    this.water -= water;
    this.caught.ethanol += alcohol;
    this.caught.water += water;
    const { out } = this;
    if (out - (this.history.at(-1)?.[0] ?? -1) >= this.model.millilitres / 80)
      this.history = [...this.history, [out, boils]];
  }

  get reading(): ApparatusReading {
    const { out, left, celsius, vapour, history } = this;
    const strength = out > 0.05 ? (ethanolVolume(this.caught.ethanol) / out) * 100 : null;
    const kept = left > 0 ? (ethanolVolume(this.ethanol) / left) * 100 : null;
    return {
      quantities: [
        { key: 'strength', label: 'Alcohol recogido', value: strength, unit: '%' },
        { key: 'out', label: 'Recogido', value: out, unit: 'mL' },
        { key: 'celsius', label: 'Matraz', value: celsius, unit: '°C', digits: 3 },
        { key: 'vapour', label: 'Vapor', value: vapour, unit: '°C', digits: 3 },
        { key: 'kept', label: 'Alcohol en el matraz', value: kept, unit: '%' },
      ],
      status:
        left > 0 && left < this.model.millilitres * 0.04
          ? 'Matraz casi seco: apagado'
          : this.boiling > 0
            ? `Destilando. ${shownPace(this.pace)}`
            : `Calentando. ${shownPace(this.pace)}`,
      ...(history.length > 1 ? { curve: { x: 'mL', y: '°C', points: history } } : {}),
    };
  }
}

/** s que tardan en enfriarse, y en evaporarse, los 100 mL del vaso; y cristales que nacen. */
const WAYS = {
  slow: { cools: 9000, dries: Infinity, seeds: 4 },
  fast: { cools: 150, dries: Infinity, seeds: 70 },
  dry: { cools: 3600, dries: 432_000, seeds: 6 },
} as const;
const HOT = 60;

/** Vaso con una disolución saturada en caliente, en la que crecen cristales. */
export class Crystals extends Apparatus<ModelOf<'crystals'>> {
  private elapsed = 0;
  private celsius = HOT;
  /** g de agua y g de sólido. */
  private water = 100;
  grams = 0;
  private pace = 1;
  private was = this.model;

  get seeds(): number {
    return WAYS[this.model.way].seeds;
  }

  step(dt: number, world: Surroundings): void {
    // Otra sal u otra forma de hacerlo es otro vaso.
    if (this.was.salt !== this.model.salt || this.was.way !== this.model.way) {
      Object.assign(this, { was: this.model, elapsed: 0, celsius: HOT, water: 100, grams: 0 });
    }
    if (!world.isActive(this.entity.id)) return;
    this.pace = paceOf(world, this);
    const time = dt * this.pace;
    const { cools, dries } = WAYS[this.model.way];
    this.elapsed += time;
    const room = world.rules.temperature;
    this.celsius += (room - this.celsius) * (1 - Math.exp(-time / cools));
    this.water = Math.max(8, this.water - (100 / dries) * time);
    const salt = SALTS[this.model.salt]!;
    const all = soluble(salt, HOT);
    const spare = Math.max(0, all - (soluble(salt, this.celsius) * this.water) / 100);
    // Lo que sobra tarda un rato en encontrar un cristal al que pegarse.
    this.grams += (spare - this.grams) * (1 - Math.exp(-time / (cools * 0.1)));
  }

  /** mm de lado de cada uno. */
  get size(): number {
    const { density } = SALTS[this.model.salt]!;
    return Math.cbrt(this.grams / this.seeds / density) * 10;
  }
  /** De 0 a 1: el agua que queda. */
  get level(): number {
    return this.water / 100;
  }

  get reading(): ApparatusReading {
    return {
      quantities: [
        { key: 'size', label: 'Lado del cristal', value: this.size, unit: 'mm' },
        { key: 'grams', label: 'Cristalizado', value: this.grams, unit: 'g' },
        { key: 'celsius', label: 'Agua', value: this.celsius, unit: '°C' },
        { key: 'hours', label: 'Han pasado', value: this.elapsed / 3600, unit: 'h' },
      ],
      status: `${clock(this.elapsed)}. ${shownPace(this.pace)}`,
    };
  }
}

/** m²/s con los que el agua sube por el papel: 10 cm en un cuarto de hora, y cada vez más despacio. */
const SOAKS = 0.1 ** 2 / 900;

/** Tira de papel con una raya de rotulador y el pie en agua. */
export class Chromatography extends Apparatus<ModelOf<'paper'>> {
  private elapsed = 0;
  private pace = 1;

  step(dt: number, world: Surroundings): void {
    if (!world.isActive(this.entity.id)) return;
    this.pace = paceOf(world, this);
    this.elapsed += dt * this.pace;
  }

  /** m que ha subido el agua por encima de la raya. */
  get front(): number {
    return Math.min(Math.sqrt(SOAKS * this.elapsed), this.model.length);
  }

  get spots() {
    const { front } = this;
    return INKS[this.model.ink]!.dyes.map(({ color, climbs }) => ({
      color,
      at: front * climbs,
      // Se ensanchan mientras suben.
      wide: 0.0025 + front * 0.045 * (climbs > 0 ? 1 : 0),
    }));
  }

  get reading(): ApparatusReading {
    const { front, spots } = this;
    const highest = Math.max(...spots.map(({ at }) => at));
    const apart = spots.filter(
      ({ at, wide }, i) => i === 0 || at - spots[i - 1]!.at > (wide + spots[i - 1]!.wide) * 0.9,
    ).length;
    return {
      quantities: [
        { key: 'front', label: 'Agua', value: front * 100, unit: 'cm' },
        { key: 'highest', label: 'Mancha más alta', value: highest * 100, unit: 'cm' },
        { key: 'colors', label: 'Colores que se ven', value: apart, unit: '' },
        { key: 'minutes', label: 'Han pasado', value: this.elapsed / 60, unit: 'min' },
      ],
      status: `${clock(this.elapsed)}. ${shownPace(this.pace)}`,
    };
  }
}
