import { rotate, subtract, type Vec3 } from '@/core/math';
import { FRAMES, STRENGTHS } from '@/entities/ground/data';
import { mercalli, shakeAt, STOREY, Sway, swayPitch } from '@/systems/materials/quake';
import { breaksAt, pull, push } from '@/systems/materials/strength';
import { Apparatus, type ApparatusReading, type ModelOf, type Surroundings } from './types';

/** mm que mide lo que se estira de una probeta, y mm² de su sección: 10 mm de diámetro. */
export const GAUGE = 50;
const SECTION = Math.PI * 25;
/** kN a los que se para la máquina, y lo más que aplasta. */
const LIMIT = 100;
const FLATTEST = 0.75;
/**
 * s que tarda en romperse, como poco. Lo que apenas cede se carga poco a poco, como en un laboratorio de
 * verdad: al ritmo del acero, el hormigón se partiría en un parpadeo.
 */
const SLOWEST = 7;
/** Puntos de su gráfica. */
const POINTS = 160;

/** Prensa de ensayos: estira o aplasta una probeta hasta que se rompe. */
export class Press extends Apparatus<ModelOf<'press'>> {
  /** De 0 en adelante: lo que se ha alargado, o acortado, respecto a su largo. */
  strain = 0;
  broken = false;
  private stress = 0;
  private most = 0;
  private isFull = false;
  private curve: (readonly [number, number])[] = [];
  private was = this.model;

  private restart(): void {
    Object.assign(this, { strain: 0, broken: false, stress: 0, most: 0, isFull: false, curve: [] });
  }

  step(dt: number, world: Surroundings): void {
    const { material, pulls } = this.model;
    if (this.was.material !== material || this.was.pulls !== pulls) {
      this.was = this.model;
      this.restart();
    }
    if (!world.isActive(this.entity.id)) {
      // Al pararla se cambia la probeta rota por otra nueva.
      if (this.strain > 0) this.restart();
      return;
    }
    if (this.broken || this.isFull) return;
    const specimen = STRENGTHS[material]!;
    const breaks = breaksAt(specimen, pulls);
    const pace = Math.min(world.controlOf(this.entity) / 60 / GAUGE, breaks / SLOWEST);
    const next = this.strain + pace * dt;
    this.strain = Math.min(next, breaks);
    this.stress = pulls ? pull(specimen, this.strain) : push(specimen, this.strain);
    this.most = Math.max(this.most, this.stress);
    const last = this.curve.at(-1)?.[0] ?? -1;
    // Las que apenas se alargan necesitan puntos mucho más juntos.
    const reach = Math.min(breaks, pulls ? Infinity : FLATTEST);
    if (this.strain * 100 - last > (reach * 100) / POINTS)
      this.curve = [...this.curve, [this.strain * 100, this.stress]];
    if (next >= breaks) {
      this.broken = true;
      this.curve = [...this.curve, [this.strain * 100, 0]];
      this.stress = 0;
    }
    this.isFull = this.force > LIMIT || (!pulls && this.strain >= FLATTEST);
  }

  /** kN */
  private get force(): number {
    return (this.stress * SECTION) / 1000;
  }

  get reading(): ApparatusReading {
    const { strain, stress, most, broken, curve, force, isFull } = this;
    const held = { key: 'most', label: 'Lo más que aguantó', value: most, unit: 'MPa' };
    return {
      quantities: [
        // Lo primero es lo que enseña su pantalla: ya rota, lo que ha aguantado.
        ...(broken ? [held] : []),
        { key: 'stress', label: 'Tensión', value: stress, unit: 'MPa' },
        { key: 'force', label: 'Fuerza', value: force, unit: 'kN' },
        {
          key: 'strain',
          label: this.model.pulls ? 'Se ha alargado' : 'Se ha acortado',
          value: strain * 100,
          unit: '%',
        },
        ...(broken ? [] : [held]),
      ],
      ...(broken
        ? {
            status: `Rota: aguantó ${most.toLocaleString('es', { maximumSignificantDigits: 3 })} MPa`,
          }
        : isFull
          ? { status: 'La prensa no da más de sí' }
          : {}),
      ...(curve.length > 1 ? { curve: { x: '%', y: 'MPa', points: curve } } : {}),
    };
  }
}

/** Mesa vibratoria: mueve de verdad lo que tiene encima. */
export class Shaker extends Apparatus<ModelOf<'shaker'>> {
  private elapsed = 0;
  private peak = 0;
  private frequency = 0;
  /** m */
  offset = 0;

  step(dt: number, world: Surroundings): void {
    const isOn = world.isActive(this.entity.id);
    const frequency = isOn ? world.controlOf(this.entity) : 0;
    if (frequency !== this.frequency) this.elapsed = 0;
    this.frequency = frequency;
    this.elapsed += dt;
    const { amplitude, quake } = this.model;
    const { offset, acceleration } = shakeAt(this.elapsed, frequency, amplitude, quake);
    this.offset = offset;
    this.peak = Math.max(
      Math.abs(acceleration),
      this.peak * Math.exp(-dt * (quake ? 0.17 : 0.05 + 0.1 * frequency)),
    );
    if (isOn) world.shake(this.entity.id, offset, dt);
  }

  get reading(): ApparatusReading {
    const { peak, frequency } = this;
    return {
      quantities: [
        { key: 'peak', label: 'Aceleración', value: peak / 9.81, unit: 'g' },
        { key: 'frequency', label: 'Frecuencia', value: frequency, unit: 'Hz' },
        {
          key: 'mercalli',
          label: 'Escala de Mercalli',
          value: Math.round(mercalli(peak)),
          unit: 'de 12',
          digits: 2,
        },
      ],
      ...(frequency > 0 ? {} : { status: 'Quieta' }),
    };
  }
}

/** Sigue a un aparato y dice cómo se mueve el suelo bajo él, a lo largo de su X. */
class Footing {
  private last: Vec3 | null = null;
  private speed = 0;
  /** m/s² */
  acceleration = 0;
  /** m que se ha apartado de donde empezó. */
  offset = 0;

  follow(dt: number, position: Vec3, axis: Vec3): void {
    const along = this.last ? subtract(position, this.last) : ([0, 0, 0] as Vec3);
    const moved = along[0] * axis[0] + along[1] * axis[1] + along[2] * axis[2];
    this.last = position;
    // La han cogido y puesto en otro sitio: no es un terremoto.
    if (Math.abs(moved) > 0.2) {
      this.speed = this.acceleration = this.offset = 0;
      return;
    }
    const speed = moved / dt;
    this.acceleration = (speed - this.speed) / dt;
    this.speed = speed;
    this.offset += moved;
  }
}

const axisOf = (world: Surroundings, { entity }: Apparatus) =>
  rotate(world.poseOf(entity).rotation, [1, 0, 0]);

/** Maqueta de un edificio que se balancea como uno de verdad de esos pisos. */
export class Tower extends Apparatus<ModelOf<'tower'>> {
  private readonly footing = new Footing();
  private sway = this.build();
  private most = 0;
  private was = this.model;
  /** s desde que se cayó; null si está en pie. */
  fallen: number | null = null;

  private build(): Sway {
    const { floors, frame, damper } = this.model;
    return new Sway(floors, FRAMES[frame]!.damping, damper);
  }

  /** m que se apartan su punta y su contrapeso, en un edificio de verdad. */
  get top(): number {
    return this.sway.top;
  }
  get weight(): number {
    return this.sway.damper;
  }

  step(dt: number, world: Surroundings): void {
    const { floors, frame, damper } = this.model;
    if (this.was.floors !== floors || this.was.frame !== frame || this.was.damper !== damper) {
      Object.assign(this, { was: this.model, sway: this.build(), most: 0, fallen: null });
    }
    this.footing.follow(dt, world.poseOf(this.entity).position, axisOf(world, this));
    if (this.fallen !== null) {
      this.fallen += dt;
      return;
    }
    this.sway.step(dt, this.footing.acceleration);
    this.most = Math.max(this.most, this.drift);
    if (this.drift > FRAMES[frame]!.drift) this.fallen = 0;
  }

  /** Lo que se tuerce respecto a su alto. */
  private get drift(): number {
    return Math.abs(this.sway.top) / (this.model.floors * STOREY);
  }

  get reading(): ApparatusReading {
    const { floors, frame } = this.model;
    const limit = FRAMES[frame]!.drift;
    return {
      quantities: [
        {
          key: 'top',
          label: 'Arriba se aparta',
          value: this.fallen === null ? Math.abs(this.sway.top) * 100 : null,
          unit: 'cm',
        },
        { key: 'own', label: 'Su frecuencia', value: swayPitch(floors), unit: 'Hz' },
        {
          key: 'worst',
          label: 'Lo peor, de lo que aguanta',
          value: Math.min(100, (this.most / limit) * 100),
          unit: '%',
        },
      ],
      ...(this.fallen === null ? {} : { status: 'Se ha caído' }),
    };
  }
}

/** Hz y freno del péndulo de un sismógrafo, y s que caben en su papel. */
const PENDULUM = 0.4;
const BRAKE = 0.7;
const PAPER = 12;
const SAMPLES = 180;

/** Sismógrafo: una masa que se queda quieta mientras el suelo se mueve. */
export class Seismograph extends Apparatus<ModelOf<'seismograph'>> {
  private readonly footing = new Footing();
  /** m de la masa respecto al suelo. */
  private swing = 0;
  private speed = 0;
  private trace: number[] = [];
  private wait = 0;

  step(dt: number, world: Surroundings): void {
    this.footing.follow(dt, world.poseOf(this.entity).position, axisOf(world, this));
    const w = 2 * Math.PI * PENDULUM;
    this.speed +=
      (-(w ** 2) * this.swing - 2 * BRAKE * w * this.speed - this.footing.acceleration) * dt;
    this.swing += this.speed * dt;
    this.wait += dt;
    if (this.wait < PAPER / SAMPLES) return;
    this.wait = 0;
    this.trace = [...this.trace.slice(1 - SAMPLES), -this.swing * 1000];
  }

  get reading(): ApparatusReading {
    const { trace } = this;
    const most = trace.reduce((max, mm) => Math.max(max, Math.abs(mm)), 0);
    // Cuenta las veces que cruza el centro hacia arriba.
    let [first, last, count] = [0, 0, 0];
    for (let i = 1; i < trace.length; i++) {
      if (!(trace[i - 1]! < 0 && trace[i]! >= 0) || most < 0.3) continue;
      if (count === 0) first = i;
      last = i;
      count++;
    }
    const beat = count > 1 ? ((count - 1) * SAMPLES) / ((last - first) * PAPER) : null;
    return {
      quantities: [
        { key: 'most', label: 'Mayor sacudida', value: most, unit: 'mm' },
        { key: 'beat', label: 'Frecuencia', value: beat, unit: 'Hz' },
      ],
      curve: {
        x: 's',
        y: 'mm',
        points: trace.map(
          (mm, i) => [((i + SAMPLES - trace.length) * PAPER) / SAMPLES, mm] as const,
        ),
      },
    };
  }
}
