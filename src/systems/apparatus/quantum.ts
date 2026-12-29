import { compose, IDENTITY, type Vec3 } from '@/core/math';
import { CATHODES, ISOTOPES, SHIELDS, type Ray } from '@/entities/quantum/data';
import { crosses, Dice, photonEnergy, remains, slitPattern } from '@/systems/quantum/particles';
import { Apparatus, type ApparatusReading, type ModelOf, type Surroundings } from './types';

const placeOf = (world: Surroundings, { entity }: Apparatus, position: Vec3): Vec3 =>
  compose(world.poseOf(entity), { position, rotation: IDENTITY }).position;

/** Cápsula con un isótopo. */
export class Source extends Apparatus<ModelOf<'source'>> {
  /** s desde que se preparó. */
  private age = 0;
  private was = this.model.isotope;
  position: Vec3 = [0, 0, 0];

  get isotope() {
    return ISOTOPES[this.model.isotope]!;
  }

  /** Desintegraciones por segundo. */
  get activity(): number {
    return this.model.becquerels * remains(this.isotope, this.age);
  }

  step(dt: number, world: Surroundings): void {
    this.position = placeOf(world, this, [0, this.model.top, 0]);
    this.age += dt;
    // El botón saca material recién hecho; otro isótopo, también.
    if (world.controlOf(this.entity) > 0.5 || this.was !== this.model.isotope) {
      this.was = this.model.isotope;
      this.age = 0;
    }
  }

  get reading(): ApparatusReading {
    const { halfLife } = this.isotope;
    return {
      quantities: [
        { key: 'activity', label: 'Actividad', value: this.activity / 1000, unit: 'kBq' },
        { key: 'age', label: 'Desde que se preparó', value: this.age, unit: 's' },
        {
          key: 'half',
          label: 'Queda la mitad cada',
          value: halfLife === Infinity ? null : halfLife,
          unit: 's',
        },
      ],
    };
  }
}

/** Pantalla para frenar los rayos. No hace nada por sí sola: la miran los que miden. */
export class Shield extends Apparatus<ModelOf<'shield'>> {
  step(): void {}

  /** g/cm² */
  get grams(): number {
    return (SHIELDS[this.model.material]!.density * this.model.millimetres) / 10;
  }

  get reading(): ApparatusReading {
    return {
      quantities: [
        { key: 'thick', label: 'Grosor', value: this.model.millimetres, unit: 'mm' },
        { key: 'grams', label: 'Por cada cm²', value: this.grams, unit: 'g' },
      ],
    };
  }
}

/** g/cm² que hay entre dos puntos: lo que se cruce y el aire. */
function matterBetween(
  world: Surroundings,
  all: readonly Apparatus[],
  from: Vec3,
  to: Vec3,
  ignored: readonly string[],
): number {
  const away = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  // 1 kg/m³ y 1 m son 0,1 g/cm².
  const air = world.rules.air * away * 0.1;
  return world.crossed(from, to, ignored).reduce((sum, { id, metres, density }) => {
    const shield = all.find((other) => other instanceof Shield && other.entity.id === id);
    return sum + (shield instanceof Shield ? shield.grams : metres * density * 0.1);
  }, air);
}

/** Rayos por segundo que cuenta sin que haya ninguna fuente, y parte de los que pillan. */
const BACKGROUND = 0.4;
const CATCHES: Readonly<Record<Ray, number>> = { alpha: 0.5, beta: 0.8, gamma: 0.02 };
/** s a los que se promedia lo que marca. */
const SETTLES = 3;

/** Contador Geiger. */
export class Geiger extends Apparatus<ModelOf<'geiger'>> {
  private readonly dice = new Dice(20_011);
  /** Los que ha contado, y los de este paso. */
  total = 0;
  clicks = 0;
  private rate = BACKGROUND;
  private elapsed = 0;

  step(dt: number, world: Surroundings, others: readonly Apparatus[]): void {
    const tip = placeOf(world, this, this.model.tip);
    let expected = BACKGROUND;
    for (const source of others) {
      if (!(source instanceof Source)) continue;
      const { position, isotope, activity } = source;
      const away = Math.hypot(tip[0] - position[0], tip[1] - position[1], tip[2] - position[2]);
      if (away > 6) continue;
      // Parte de la esfera que tapa su ventana.
      const window = this.model.window;
      const seen = 0.5 * (1 - away / Math.hypot(away, window));
      const grams = matterBetween(world, others, position, tip, [source.entity.id, this.entity.id]);
      expected += activity * seen * CATCHES[isotope.ray] * crosses(isotope, grams);
    }
    this.clicks = this.dice.poisson(expected * dt);
    this.total += this.clicks;
    this.elapsed += dt;
    // Al principio promedia lo poco que lleva.
    const settle = Math.min(SETTLES, Math.max(0.2, this.elapsed));
    this.rate += (this.clicks / dt - this.rate) * (1 - Math.exp(-dt / settle));
  }

  get reading(): ApparatusReading {
    return {
      quantities: [
        { key: 'rate', label: 'Ahora', value: this.rate, unit: 'por segundo' },
        { key: 'total', label: 'En total', value: this.total, unit: '', digits: 6 },
        {
          key: 'mean',
          label: 'De media',
          value: this.elapsed > 0 ? this.total / this.elapsed : null,
          unit: 'por segundo',
        },
      ],
    };
  }
}

export interface Track {
  readonly ray: Ray | 'muon';
  /** De 0 a 1 en la cámara, con los puntos por los que pasa. */
  readonly points: readonly (readonly [number, number])[];
  readonly born: number;
}

/** Rastros por segundo sin ninguna fuente, y s que se ve cada uno. */
const NATURAL = { muon: 0.7, alpha: 0.12, beta: 0.9 } as const;
export const FADES = 2.6;

/** Cámara de niebla: cada partícula deja un rastro de gotitas, como un avión. */
export class CloudChamber extends Apparatus<ModelOf<'cloud'>> {
  private readonly dice = new Dice(907);
  tracks: readonly Track[] = [];
  time = 0;
  private seen = 0;

  private track(ray: Track['ray'], start: readonly [number, number] | null): Track {
    const { dice } = this;
    let [x, y] = start ?? [dice.next(), dice.next()];
    let turn = dice.next() * Math.PI * 2;
    const points: (readonly [number, number])[] = [[x, y]];
    // Alfa: corto y recto. Beta: fino y a trompicones. Muon: cruza de lado a lado.
    if (ray === 'muon') {
      [x, y] = [0.5 + Math.cos(turn) * 0.75, 0.5 + Math.sin(turn) * 0.75];
      const aim = turn + Math.PI + (dice.next() - 0.5) * 1.1;
      return {
        ray,
        born: this.time,
        points: [
          [x, y],
          [x + Math.cos(aim) * 1.6, y + Math.sin(aim) * 1.6],
        ],
      };
    }
    const steps = ray === 'alpha' ? 3 : 16;
    const long = ray === 'alpha' ? 0.045 + dice.next() * 0.012 : 0.028;
    for (let i = 0; i < steps; i++) {
      if (ray !== 'alpha') turn += (dice.next() - 0.5) * (0.4 + i * 0.07);
      x += Math.cos(turn) * long;
      y += Math.sin(turn) * long;
      points.push([x, y]);
    }
    return { ray, born: this.time, points };
  }

  step(dt: number, world: Surroundings, others: readonly Apparatus[]): void {
    this.time += dt;
    const fresh: Track[] = [];
    const add = (ray: Track['ray'], rate: number, start: readonly [number, number] | null) => {
      const count = Math.min(6, this.dice.poisson(rate * dt));
      for (let i = 0; i < count; i++) fresh.push(this.track(ray, start));
    };
    for (const [ray, rate] of Object.entries(NATURAL)) add(ray as Track['ray'], rate, null);
    const centre = placeOf(world, this, [0, 0, 0]);
    const { side } = this.model;
    for (const source of others) {
      if (!(source instanceof Source)) continue;
      const [dx, dy, dz] = [0, 1, 2].map((axis) => source.position[axis]! - centre[axis]!);
      if (Math.hypot(dx!, dy!, dz!) > side * 1.6) continue;
      // Un gamma casi nunca deja rastro: a veces arranca un electrón.
      const rate = { alpha: 9, beta: 14, gamma: 2 }[source.isotope.ray];
      const share = Math.min(1, source.activity / 20_000);
      const at = [0.5 + dx! / side, 0.5 + dz! / side] as const;
      const isInside = at.every((n) => n > 0.02 && n < 0.98);
      add(
        source.isotope.ray === 'gamma' ? 'beta' : source.isotope.ray,
        rate * share,
        isInside ? at : null,
      );
    }
    this.seen += fresh.length;
    this.tracks = [...this.tracks.filter(({ born }) => this.time - born < FADES), ...fresh].slice(
      -160,
    );
  }

  get reading(): ApparatusReading {
    return {
      quantities: [
        {
          key: 'rate',
          label: 'Rastros',
          value: this.time > 1 ? (this.seen / this.time) * 60 : null,
          unit: 'por minuto',
        },
        { key: 'total', label: 'En total', value: this.seen, unit: '', digits: 6 },
      ],
    };
  }
}

/** m de media pantalla, y barras de su cuenta. */
export const SCREEN = 0.03;
const BINS = 60;
const DOTS = 6000;

/** Doble rendija a la que llega la luz grano a grano. */
export class DoubleSlit extends Apparatus<ModelOf<'slits'>> {
  private readonly dice = new Dice(4242);
  /** x de cada llegada, de −1 a 1, y su altura, de −1 a 1. */
  dots: Float32Array = new Float32Array(DOTS * 2);
  count = 0;
  private bins = new Float32Array(BINS);
  private was = this.model;

  private clear(): void {
    this.count = 0;
    this.bins = new Float32Array(BINS);
    this.was = this.model;
  }

  step(dt: number, world: Surroundings): void {
    const { model, was, dice } = this;
    const { gap, wave, watched } = model;
    if (was.gap !== gap || was.wave !== wave || was.watched !== watched) this.clear();
    const arrivals = Math.min(400, dice.poisson(world.controlOf(this.entity) * dt));
    const slits = { gap: gap / 1000, width: gap / 5000, wave: wave * 1e-9, away: 1 };
    for (let i = 0; i < arrivals; i++) {
      // Se tira un sitio al azar y se acepta según la luz que le toca.
      let x: number;
      do x = dice.next() * 2 - 1;
      while (dice.next() > slitPattern(x * SCREEN, slits, watched));
      const at = this.count % DOTS;
      this.dots[at * 2] = x;
      this.dots[at * 2 + 1] = dice.next() * 2 - 1;
      this.bins[Math.min(BINS - 1, Math.floor(((x + 1) / 2) * BINS))]!++;
      this.count++;
    }
  }

  get reading(): ApparatusReading {
    const { gap, wave, watched } = this.model;
    return {
      quantities: [
        { key: 'count', label: 'Han llegado', value: this.count, unit: 'fotones', digits: 6 },
        {
          key: 'fringe',
          label: 'Entre franja y franja',
          value: watched ? null : (wave * 1e-9 * 1000) / (gap / 1000),
          unit: 'mm',
        },
      ],
      ...(this.count > 0
        ? {
            curve: {
              x: 'mm',
              y: 'fotones',
              points: [...this.bins].map(
                (n, i) => [((i + 0.5) / BINS - 0.5) * 2 * SCREEN * 1000, n] as const,
              ),
            },
          }
        : { status: 'Sube la luz: llega grano a grano' }),
    };
  }
}

/** µA con toda la luz, si cada fotón arrancara lo suyo. */
const MOST_CURRENT = 8;

/** Célula fotoeléctrica: la luz arranca electrones de un metal, si es del color que hace falta. */
export class Photocell extends Apparatus<ModelOf<'photocell'>> {
  wave = 500;

  step(_dt: number, world: Surroundings): void {
    this.wave = world.controlOf(this.entity);
  }

  /** eV que le sobran a cada electrón. */
  get spare(): number {
    return photonEnergy(this.wave) - CATHODES[this.model.metal]!.work;
  }

  /** µA */
  get current(): number {
    // A igual potencia, con más energía por fotón llegan menos.
    return this.spare > 0 ? (MOST_CURRENT * this.model.light * this.wave) / 500 : 0;
  }

  get reading(): ApparatusReading {
    const { spare, wave, current } = this;
    return {
      quantities: [
        { key: 'current', label: 'Corriente', value: current, unit: 'µA' },
        { key: 'spare', label: 'Cada electrón sale con', value: Math.max(0, spare), unit: 'eV' },
        { key: 'photon', label: 'Cada fotón trae', value: photonEnergy(wave), unit: 'eV' },
        { key: 'wave', label: 'Luz', value: wave, unit: 'nm' },
      ],
      ...(spare > 0 ? {} : { status: 'No sale ningún electrón' }),
    };
  }
}
