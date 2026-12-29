import { clamp, compose, dampFactor, IDENTITY, toLocal, type Vec3 } from '@/core/math';
import type { GasKind } from '@/entities/types';
import { ATMOSPHERE, KELVIN, R, saturation, WATER_MOLAR } from '@/systems/gases/pressure';
import { Apparatus, type ApparatusReading, type ModelOf, type Surroundings } from './types';

/** Pa que ya no consigue bajar la bomba, y 1/s con los que entra el aire al abrir. */
const BEST_VACUUM = 120;
const LETS_IN = 1.6;

/** Campana de vidrio con su bomba: dentro, la presión es otra. */
export class BellJar extends Apparatus<ModelOf<'belljar'>> {
  pressure = this.model.start * ATMOSPHERE;

  /** El punto está dentro. */
  contains(world: Surroundings, point: Vec3): boolean {
    const { radius, bottom, top } = this.model;
    const [x, y, z] = toLocal(world.poseOf(this.entity), point);
    return y > bottom && y < top && Math.hypot(x, z) < radius;
  }

  step(dt: number, world: Surroundings): void {
    const { radius, bottom, top, flow } = this.model;
    const outside = world.airPressure;
    const isPumping = world.controlOf(this.entity) > 0.5;
    if (!isPumping) {
      this.pressure += (outside - this.pressure) * dampFactor(LETS_IN, dt);
      return;
    }
    const volume = Math.PI * radius ** 2 * (top - bottom);
    // Lo que hierve dentro también hay que sacarlo: por eso cuesta bajar con agua en la campana.
    const vapour = world.steamWithin((point) => this.contains(world, point));
    const filled = (vapour * dt * R * (KELVIN + world.rules.temperature)) / volume;
    const left = Math.exp((-flow / volume) * dt);
    const floor = Math.min(BEST_VACUUM, outside);
    this.pressure = floor + (this.pressure - floor) * left + filled;
  }

  get reading(): ApparatusReading {
    const { pressure } = this;
    return {
      quantities: [
        { key: 'pressure', label: 'Presión', value: pressure / 1000, unit: 'kPa', digits: 3 },
        { key: 'share', label: 'Del aire normal', value: (pressure / ATMOSPHERE) * 100, unit: '%' },
      ],
    };
  }
}

/** 1/s con los que un gas encerrado iguala su temperatura con la de fuera. */
const SETTLES = 0.35;
/** Un gas de moléculas dobles, como el aire. */
const GAMMA = 1.4;

/** Jeringa tapada: el gas no sale, así que al apretar sube su presión. */
export class Syringe extends Apparatus<ModelOf<'syringe'>> {
  /** L */
  volume = 0;
  private celsius: number | null = null;
  private pressure = ATMOSPHERE;

  step(dt: number, world: Surroundings): void {
    const { capacity, area } = this.model;
    const room = world.rules.temperature;
    const start = capacity / 2;
    const wanted = (capacity * clamp(world.controlOf(this.entity), 5, 100)) / 100;
    if (this.celsius === null) [this.celsius, this.volume] = [room, wanted];
    // El émbolo no salta: recorre toda la jeringa en medio segundo.
    const most = 2 * capacity * dt;
    const next = this.volume + clamp(wanted - this.volume, -most, most);
    // Al apretarlo deprisa se calienta, como el inflador de una bici.
    const kelvin = (this.celsius + KELVIN) * (this.volume / next) ** (GAMMA - 1);
    this.volume = next;
    this.celsius = kelvin - KELVIN;
    this.celsius += (room - this.celsius) * dampFactor(SETTLES, dt);
    // Se tapó a medio llenar, con el aire normal.
    this.pressure = (ATMOSPHERE * start * (this.celsius + KELVIN)) / (next * (KELVIN + 20));
    this.force = (this.pressure - world.airPressure) * area;
  }
  private force = 0;

  get reading(): ApparatusReading {
    return {
      quantities: [
        { key: 'pressure', label: 'Presión', value: this.pressure / 1000, unit: 'kPa', digits: 4 },
        { key: 'volume', label: 'Volumen', value: this.volume * 1000, unit: 'mL', digits: 4 },
        { key: 'celsius', label: 'Temperatura', value: this.celsius, unit: '°C', digits: 3 },
        { key: 'force', label: 'Empuja con', value: this.force, unit: 'N', digits: 3 },
      ],
    };
  }
}

/** mol/s que salen con la llave abierta del todo, y m a los que llega a un globo. */
const FLOW = 0.12;
const NEAR = 0.4;
const GAS_NAMES: Readonly<Record<GasKind, string>> = {
  helium: 'Helio',
  hydrogen: 'Hidrógeno',
  air: 'Aire',
  carbonic: 'CO₂',
};

/** Bombona: mucho gas en poco sitio. Hincha el globo que tenga en la boca. */
export class Bottle extends Apparatus<ModelOf<'bottle'>> {
  private moles = this.full;
  private celsius = 20;
  private flowing: 'closed' | 'filling' | 'escaping' = 'closed';

  private get full(): number {
    return (this.model.bar * 1e5 * this.model.litres) / 1000 / (R * (KELVIN + 20));
  }

  step(dt: number, world: Surroundings): void {
    this.celsius = world.rules.temperature;
    const opening = world.controlOf(this.entity) / 100;
    const over = this.pressure - world.airPressure;
    if (!world.isActive(this.entity.id) || opening <= 0 || over <= 0) {
      this.flowing = 'closed';
      return;
    }
    const moles = Math.min(this.moles, FLOW * opening * Math.min(1, over / 1e6) * dt);
    const pose = world.poseOf(this.entity);
    const mouth = compose(pose, { position: this.model.mouth, rotation: IDENTITY }).position;
    this.moles -= moles;
    this.flowing = world.inflate(mouth, NEAR, this.model.gas, moles) ? 'filling' : 'escaping';
  }

  private get pressure(): number {
    return (this.moles * R * (this.celsius + KELVIN)) / (this.model.litres / 1000);
  }

  get reading(): ApparatusReading {
    const gas = GAS_NAMES[this.model.gas];
    const status = {
      closed: `${gas}: cerrada`,
      filling: `${gas}: hinchando`,
      escaping: `${gas}: se escapa al aire`,
    }[this.flowing];
    return {
      quantities: [
        { key: 'pressure', label: 'Presión', value: this.pressure / 1e5, unit: 'bar', digits: 4 },
        { key: 'moles', label: 'Le quedan', value: this.moles, unit: 'mol', digits: 4 },
      ],
      status,
    };
  }
}

/** kJ/(kg·K) del agua, J/kg para evaporarla y kg de agua a los que equivale el hierro. */
const HEAT = 4186;
const VAPORIZE = 2.2e6;
const IRON = 0.12;
/** W/K que pierde la caldera, que va forrada. */
const LOSS = 0.9;
/** rad/s a los que ya no empuja, con toda su presión: el vapor no entra tan deprisa. */
const FASTEST = 130;

/** Caldera, cilindro de doble efecto y su volante. */
export class SteamEngine extends Apparatus<ModelOf<'steam'>> {
  private celsius = this.model.celsius;
  private water = this.model.litres;
  private torque = 0;
  private spin = 0;
  private isVenting = false;
  /** Vueltas que ha dado, para dibujar el pistón. */
  turned = 0;

  /** Pa por encima de los de fuera. */
  private gauge = 0;

  step(dt: number, world: Surroundings): void {
    const { displacement, power, limit } = this.model;
    const { entity } = this;
    if (!world.isActive(entity.id)) {
      world.drive(entity.id, null);
      return;
    }
    const outside = world.airPressure;
    const isDry = this.water <= 0.01;
    this.spin = Math.abs(world.outputSpin(entity.id));
    this.turned += (this.spin * dt) / (2 * Math.PI);
    const pressure = Math.max(outside, isDry ? outside : saturation(this.celsius));
    this.gauge = pressure - outside;
    const kelvin = this.celsius + KELVIN;
    // kg de vapor que se lleva el cilindro en cada vuelta, y lo que suelta la válvula.
    const density = (pressure * WATER_MOLAR) / (R * kelvin);
    let used = this.gauge > 0 ? ((displacement * this.spin) / (2 * Math.PI)) * density * dt : 0;
    this.isVenting = this.gauge > limit * 1e5;
    if (this.isVenting) used += ((this.gauge - limit * 1e5) / 1e5) * 0.004 * dt;
    used = Math.min(used, this.water);
    this.water -= used;
    const fire = (isDry ? 0 : power) * (world.controlOf(entity) / 100);
    const lost = LOSS * (this.celsius - world.rules.temperature);
    const gained = (fire - lost) * dt - used * VAPORIZE;
    this.celsius += gained / ((this.water + IRON) * HEAT);
    // El par baja con la velocidad; el resto lo pone la carga.
    this.torque = (this.gauge * displacement) / (2 * Math.PI);
    const top = FASTEST * Math.sqrt(Math.min(1, this.gauge / (limit * 1e5)));
    world.drive(
      entity.id,
      top > 1 ? { speed: top, gain: this.torque / top } : { speed: 0, gain: 0 },
    );
  }

  get reading(): ApparatusReading {
    const { gauge, spin, torque } = this;
    const top = FASTEST * Math.sqrt(Math.min(1, gauge / (this.model.limit * 1e5)));
    const now = top > 1 ? Math.max(0, torque * (1 - spin / top)) : 0;
    const status =
      this.water <= 0.01
        ? 'Sin agua'
        : this.isVenting
          ? 'La válvula suelta vapor'
          : gauge <= 0
            ? 'Calentando el agua'
            : undefined;
    return {
      quantities: [
        { key: 'pressure', label: 'Presión', value: gauge / 1e5, unit: 'bar', digits: 3 },
        { key: 'celsius', label: 'Caldera', value: this.celsius, unit: '°C', digits: 4 },
        { key: 'water', label: 'Agua', value: this.water * 1000, unit: 'mL', digits: 3 },
        { key: 'power', label: 'Potencia', value: now * spin, unit: 'W', digits: 3 },
      ],
      ...(status ? { status } : {}),
    };
  }
}

const MOLAR: Readonly<Record<GasKind, number>> = {
  helium: 0.004,
  hydrogen: 0.002,
  air: 0.029,
  carbonic: 0.044,
};
/** Moléculas que se ven; cada una hace de muchísimas. */
export const PARTICLES = 140;
/** Cuánto más despacio se ven de lo que van: a 500 m/s no se vería nada. */
const SLOWED = 900;
/** Radio con el que chocan, respecto al lado de la caja. */
export const BALL = 0.016;
const BINS = 14;

/** Generador fijo: el mismo gas se comporta siempre igual. */
function* randoms(seed: number): Generator<number> {
  for (let state = seed; ;) {
    state = (state * 16807) % 2147483647;
    yield state / 2147483647;
  }
}

/** Una caja con un mol de gas, y sus moléculas a la vista. */
export class ParticleBox extends Apparatus<ModelOf<'particles'>> {
  /** x, y, z seguidas, de −0,5 a 0,5 lados; y sus velocidades, en m/s de verdad. */
  readonly at = new Float32Array(PARTICLES * 3);
  readonly velocity = new Float32Array(PARTICLES * 3);
  private kelvin = 0;
  private hits = 0;
  private measured: number | null = null;
  private readonly counts = new Float32Array(BINS);

  constructor(...args: ConstructorParameters<typeof Apparatus<ModelOf<'particles'>>>) {
    super(...args);
    const random = randoms(48271);
    const next = () => random.next().value as number;
    for (let i = 0; i < PARTICLES * 3; i++) {
      this.at[i] = (next() - 0.5) * 0.9;
      this.velocity[i] = (next() - 0.5) * 2;
    }
  }

  private get mass(): number {
    return MOLAR[this.model.gas];
  }

  /** m/s de media cuadrática que tocan a esa temperatura. */
  private meanFor(kelvin: number): number {
    return Math.sqrt((3 * R * kelvin) / this.mass);
  }

  step(dt: number, world: Surroundings): void {
    const kelvin = Math.max(20, world.controlOf(this.entity) + KELVIN);
    const { at, velocity } = this;
    let squares = 0;
    for (const v of velocity) squares += v * v;
    const now = Math.sqrt(squares / PARTICLES);
    // Las paredes les dan, o les quitan, energía hasta la temperatura que se pide.
    const wanted = this.meanFor(kelvin);
    const rate = this.kelvin === 0 ? 1 : dampFactor(1.5, dt);
    const scale = 1 + (wanted / now - 1) * rate;
    this.kelvin = ((now * scale) ** 2 * this.mass) / (3 * R);
    const side = this.model.side;
    const reach = 0.5 - BALL;
    let pushed = 0;
    for (let i = 0; i < at.length; i++) {
      velocity[i]! *= scale;
      at[i]! += (velocity[i]! / SLOWED / side) * dt;
      if (Math.abs(at[i]!) > reach) {
        at[i] = Math.sign(at[i]!) * (2 * reach - Math.abs(at[i]!));
        // Lo que empuja a la pared: el doble de lo que llevaba.
        pushed += 2 * Math.abs(velocity[i]!);
        velocity[i] = -velocity[i]!;
      }
    }
    this.collide();
    // De los golpes de unas pocas a la presión de un mol: P = Σ 2·m·v / (A · t).
    const each = this.mass / PARTICLES;
    const area = 6 * side ** 2;
    this.hits += ((pushed * each) / (area * dt) - this.hits) * dampFactor(0.6, dt);
    // Se ven más despacio, y chocan con menos frecuencia en la misma medida.
    this.measured = this.hits * SLOWED * (1 - 2 * BALL);
    this.count(dt);
  }

  /** Chocan entre ellas, y así se reparten la energía: unas van deprisa y otras despacio. */
  private collide(): void {
    const { at, velocity: v } = this;
    const near = (2 * BALL) ** 2;
    for (let i = 0; i < at.length; i += 3) {
      for (let j = i + 3; j < at.length; j += 3) {
        const x = at[i]! - at[j]!;
        if (x > 2 * BALL || x < -2 * BALL) continue;
        const [y, z] = [at[i + 1]! - at[j + 1]!, at[i + 2]! - at[j + 2]!];
        const d2 = x * x + y * y + z * z;
        if (d2 > near || d2 < 1e-12) continue;
        const closing =
          (v[i]! - v[j]!) * x + (v[i + 1]! - v[j + 1]!) * y + (v[i + 2]! - v[j + 2]!) * z;
        if (closing >= 0) continue;
        const k = closing / d2;
        for (const [axis, d] of [x, y, z].entries()) {
          v[i + axis]! -= k * d;
          v[j + axis]! += k * d;
        }
      }
    }
  }

  private get widest(): number {
    return this.meanFor(this.kelvin) * 2.4;
  }

  private count(dt: number): void {
    const { velocity: v, counts, widest } = this;
    const now = new Float32Array(BINS);
    for (let i = 0; i < v.length; i += 3) {
      const speed = Math.hypot(v[i]!, v[i + 1]!, v[i + 2]!);
      now[Math.min(BINS - 1, Math.floor((speed / widest) * BINS))]!++;
    }
    const rate = dampFactor(0.5, dt);
    for (let i = 0; i < BINS; i++) counts[i]! += (now[i]! - counts[i]!) * rate;
  }

  get reading(): ApparatusReading {
    const { side } = this.model;
    const theory = (R * this.kelvin) / side ** 3;
    return {
      quantities: [
        {
          key: 'pressure',
          label: 'Presión de los golpes',
          value: (this.measured ?? 0) / 1000,
          unit: 'kPa',
          digits: 3,
        },
        { key: 'theory', label: 'P = nRT / V', value: theory / 1000, unit: 'kPa', digits: 3 },
        { key: 'kelvin', label: 'Temperatura', value: this.kelvin, unit: 'K', digits: 4 },
        {
          key: 'speed',
          label: 'Velocidad media',
          value: this.meanFor(this.kelvin),
          unit: 'm/s',
          digits: 3,
        },
      ],
      curve: {
        x: 'm/s',
        y: 'moléculas',
        points: [...this.counts].map((n, i) => [((i + 0.5) / BINS) * this.widest, n] as const),
      },
    };
  }
}
