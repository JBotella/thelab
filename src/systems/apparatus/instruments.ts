import { add, clamp, compose, dampFactor, distance, IDENTITY, scale, type Vec3 } from '@/core/math';
import type { Transform } from '@/core/math';
import {
  Apparatus,
  type ApparatusReading,
  type Crossing,
  type ModelOf,
  type Surroundings,
} from './types';

/** m/s² con los que una balanza pasa de fuerza a masa: siempre los de la Tierra. */
const STANDARD_GRAVITY = 9.81;
/** s que tardan en asentarse una balanza y un dinamómetro. */
const SETTLE = 0.25;

const at = (pose: Transform, position: Vec3): Vec3 =>
  compose(pose, { position, rotation: IDENTITY }).position;

/** Mide la fuerza que recibe, y dice la masa que la haría en la Tierra. */
export class Scale extends Apparatus<ModelOf<'scale'>> {
  private force = 0;
  private tare = 0;

  step(dt: number, world: Surroundings): void {
    const now = world.loadOn(this.entity, dt);
    this.force += (now - this.force) * dampFactor(1 / SETTLE, dt);
    if (world.controlOf(this.entity) > 0.5) this.tare = this.force;
  }

  get reading(): ApparatusReading {
    const { limit, step } = this.model;
    const net = this.force - this.tare;
    const isOver = this.force / STANDARD_GRAVITY > limit * 1.02;
    const mass = Math.round(net / STANDARD_GRAVITY / step) * step;
    return {
      quantities: [
        { key: 'mass', label: 'Masa', value: isOver ? null : mass + 0, unit: 'kg', digits: 5 },
        { key: 'force', label: 'Fuerza', value: isOver ? null : net, unit: 'N', digits: 4 },
      ],
      ...(isOver ? { status: 'Demasiado peso' } : {}),
    };
  }
}

export class Dynamometer extends Apparatus<ModelOf<'dynamometer'>> {
  private force: number | null = null;

  step(dt: number, world: Surroundings): void {
    const now = world.tensionOn(this.entity.id);
    if (now === null) this.force = null;
    else this.force = (this.force ?? 0) + (now - (this.force ?? 0)) * dampFactor(1 / SETTLE, dt);
  }

  /** Parte de su escala que marca, de 0 a 1. */
  get share(): number {
    return clamp((this.force ?? 0) / this.model.limit, 0, 1);
  }

  get reading(): ApparatusReading {
    const isOver = (this.force ?? 0) > this.model.limit;
    return {
      quantities: [
        { key: 'force', label: 'Fuerza', value: isOver ? null : this.force, unit: 'N', digits: 4 },
      ],
      ...(this.force === null
        ? { status: 'Ata una cuerda' }
        : isOver
          ? { status: 'Fuera de escala' }
          : {}),
    };
  }
}

const SHOWN = ['time', 'speed', 'period', 'since'] as const;

/** Veces que se parte en dos un paso para saber cuándo se cortó el rayo. */
const REFINE = 12;

/**
 * Barrera de luz. La física va a saltos de 1/60 s, y algo rápido corta el rayo entre dos: el
 * instante exacto sale de llevar el rayo hacia atrás con la velocidad de lo que pasa.
 */
export class Photogate extends Apparatus<ModelOf<'photogate'>> {
  private now = 0;
  private through: { readonly start: number; readonly crossing: Crossing } | null = null;
  /** Mitad de cada paso, del más nuevo al más viejo. */
  private middles: number[] = [];
  private lasted: number | null = null;
  private since: number | null = null;
  count = 0;

  /** La mitad del último paso, en el reloj común de todas las barreras. */
  get lastMiddle(): number | null {
    return this.middles[0] ?? null;
  }

  get isCut(): boolean {
    return this.through !== null;
  }

  step(dt: number, world: Surroundings, others: readonly Apparatus[]): void {
    this.now += dt;
    const pose = world.poseOf(this.entity);
    const [from, to] = [at(pose, this.model.from), at(pose, this.model.to)];
    const look = (shift: Vec3) => world.cast(add(from, shift), add(to, shift), this.entity.id);
    const crossing = look([0, 0, 0]);
    if (crossing && !this.through) {
      const start = this.now - this.edge(dt, (ago) => !look(scale(crossing.velocity, ago)));
      this.through = { start, crossing };
      this.count++;
    } else if (!crossing && this.through) {
      const { velocity } = this.through.crossing;
      const end = this.now - this.edge(dt, (ago) => look(scale(velocity, ago)) !== null);
      this.lasted = Math.max(0, end - this.through.start);
      const middle = (end + this.through.start) / 2;
      this.middles = [middle, ...this.middles].slice(0, 3);
      // De mitad a mitad: es cuando se lleva la velocidad media que mide cada una.
      const before = others
        .filter((other): other is Photogate => other instanceof Photogate && other !== this)
        .flatMap(({ lastMiddle }) => lastMiddle ?? [])
        .filter((time) => time < middle);
      this.since = before.length > 0 ? middle - Math.max(...before) : null;
      this.through = null;
    } else if (crossing && this.through) {
      // Va cambiando de velocidad mientras pasa.
      this.through = { ...this.through, crossing };
    }
  }

  /** s antes de ahora en los que empieza a cumplirse `isBefore`; `dt` como mucho. */
  private edge(dt: number, isBefore: (ago: number) => boolean): number {
    let [low, high] = [0, dt];
    for (let i = 0; i < REFINE; i++) {
      const middle = (low + high) / 2;
      if (isBefore(middle)) high = middle;
      else low = middle;
    }
    return (low + high) / 2;
  }

  get reading(): ApparatusReading {
    const { flag, shows } = this.model;
    const [last, , before] = this.middles;
    const { lasted } = this;
    const all = {
      time: { key: 'time', label: 'Tiempo de paso', value: lasted, unit: 's', digits: 4 },
      speed: {
        key: 'speed',
        label: 'Velocidad',
        value: lasted ? flag / lasted : null,
        unit: 'm/s',
        digits: 4,
      },
      period: {
        key: 'period',
        label: 'Periodo',
        value: before === undefined ? null : last! - before,
        unit: 's',
        digits: 4,
      },
      since: {
        key: 'since',
        label: 'Desde la otra',
        value: this.since,
        unit: 's',
        digits: 4,
      },
    };
    return {
      quantities: [
        all[shows],
        ...SHOWN.filter((key) => key !== shows).map((key) => all[key]),
        { key: 'count', label: 'Veces', value: this.count, unit: '', digits: 6 },
      ],
      ...(this.through ? { status: 'Algo corta el rayo' } : {}),
    };
  }
}

/** Ω a partir de los que no hay camino. */
const OPEN = 20e6;

export class Multimeter extends Apparatus<ModelOf<'multimeter'>> {
  private measured: number | null = null;
  private isLive = false;

  step(_: number, world: Surroundings): void {
    const reading = world.isActive(this.entity.id) ? world.readingOf(this.entity.id) : null;
    this.isLive = reading !== null;
    if (!reading) this.measured = null;
    else if (this.model.mode === 'voltage') this.measured = reading.voltage;
    else if (this.model.mode === 'current') this.measured = reading.current;
    else {
      const ohms = Math.abs(reading.current) > 1e-12 ? reading.voltage / -reading.current : OPEN;
      this.measured = ohms >= 0 && ohms < OPEN ? ohms : null;
    }
  }

  get reading(): ApparatusReading {
    const { measured: value } = this;
    const quantity = {
      voltage: { key: 'voltage', label: 'Tensión', value, unit: 'V', digits: 4 },
      current: { key: 'current', label: 'Corriente', value, unit: 'A', digits: 4 },
      resistance: { key: 'resistance', label: 'Resistencia', value, unit: 'Ω', digits: 4 },
    }[this.model.mode];
    const status = !this.isLive ? 'Ponlo en marcha' : value === null ? 'Sin contacto' : undefined;
    return { quantities: [quantity], ...(status ? { status } : {}) };
  }
}

/** m a los que llega el cable de la pinza, y m del borne a los que abraza. */
const REACH = 1.5;
const GRIPS = 0.09;

/**
 * Vatímetro de pinza: nota la corriente por el campo que hace alrededor del cable, sin que pase por
 * él. Por eso no se quema. La tensión la toma de la pieza de la que sale ese cable.
 */
export class Clamp extends Apparatus<ModelOf<'clamp'>> {
  /** El cable que abraza, y por dónde. */
  grip: { readonly at: Vec3; readonly direction: Vec3 } | null = null;
  private held = '';
  private current: number | null = null;
  private power = 0;
  private voltage = 0;
  private joules = 0;
  private status: string | undefined;

  step(dt: number, world: Surroundings): void {
    const from = world.poseOf(this.entity).position;
    const ends = world
      .cableEnds()
      .map((end) => ({ ...end, away: distance(end.at, from) }))
      .filter(({ away }) => away < REACH)
      .sort((a, b) => a.away - b.away);
    const [end] = ends;
    this.grip = end
      ? { at: add(end.at, scale(end.direction, GRIPS)), direction: end.direction }
      : null;
    if (!end || end.cable !== this.held || world.controlOf(this.entity) > 0.5) this.joules = 0;
    this.held = end?.cable ?? '';
    const piece = end && world.isActive(end.piece) ? world.readingOf(end.piece) : null;
    this.current = end && piece ? (end.current ?? 0) : null;
    this.voltage = Math.abs(piece?.voltage ?? 0);
    this.power = this.voltage * (this.current ?? 0);
    this.joules += this.power * dt;
    if (!end) this.status = 'Ponlo a menos de 1,5 m de un borne con cable';
    else if (end.current === null) this.status = 'El cable se ha fundido';
    else if (!piece) this.status = 'El circuito está parado';
    else this.status = undefined;
  }

  get reading(): ApparatusReading {
    const { current, power, voltage, joules, status } = this;
    const live = <T>(value: T) => (current === null ? null : value);
    return {
      quantities: [
        { key: 'power', label: 'Potencia', value: live(power), unit: 'W', digits: 4 },
        { key: 'current', label: 'Corriente', value: current, unit: 'A', digits: 4 },
        { key: 'voltage', label: 'Tensión', value: live(voltage), unit: 'V', digits: 4 },
        { key: 'energy', label: 'Energía', value: joules / 3600, unit: 'Wh', digits: 4 },
      ],
      ...(status ? { status } : {}),
    };
  }
}

export class Manometer extends Apparatus<ModelOf<'manometer'>> {
  private depth: number | null = null;
  private gauge = 0;
  private air = 0;

  step(_: number, world: Surroundings): void {
    const { gravity } = world.rules;
    const tip = at(world.poseOf(this.entity), this.model.tip);
    this.air = world.pressureAt(tip);
    const wet = world.depthAt(tip);
    this.depth = wet?.depth ?? null;
    this.gauge = wet ? wet.depth * wet.density * Math.hypot(...gravity) : 0;
  }

  get reading(): ApparatusReading {
    const { gauge, air, depth } = this;
    return {
      quantities: [
        { key: 'gauge', label: 'Presión', value: gauge / 1000, unit: 'kPa', digits: 4 },
        { key: 'total', label: 'Con el aire', value: (gauge + air) / 1000, unit: 'kPa', digits: 5 },
        {
          key: 'depth',
          label: 'Profundidad',
          value: depth === null ? null : depth * 100,
          unit: 'cm',
          digits: 4,
        },
      ],
      ...(depth === null ? { status: 'La punta está al aire' } : {}),
    };
  }
}

export class Rangefinder extends Apparatus<ModelOf<'rangefinder'>> {
  private distance: number | null = null;
  private speed: number | null = null;

  step(dt: number, world: Surroundings): void {
    const { from, range } = this.model;
    const pose = world.poseOf(this.entity);
    const hit = world.cast(at(pose, from), at(pose, add(from, [range, 0, 0])), this.entity.id);
    const isOn = world.controlOf(this.entity) > 0.5;
    const before = this.distance;
    this.distance = isOn && hit ? hit.distance : null;
    // Un salto no es algo que se mueve: es otra cosa que se ha puesto delante.
    const moved = before === null || this.distance === null ? null : (this.distance - before) / dt;
    if (moved === null || Math.abs(moved) > 60) this.speed = null;
    else this.speed = (this.speed ?? 0) + (moved - (this.speed ?? 0)) * dampFactor(12, dt);
  }

  get reading(): ApparatusReading {
    return {
      quantities: [
        { key: 'distance', label: 'Distancia', value: this.distance, unit: 'm', digits: 5 },
        { key: 'speed', label: 'Se aleja a', value: this.speed, unit: 'm/s', digits: 3 },
      ],
      ...(this.distance === null ? { status: 'Nada delante' } : {}),
    };
  }
}
