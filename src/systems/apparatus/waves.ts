import { clamp, compose, IDENTITY, scale, subtract, type Vec3 } from '@/core/math';
import type { ApparatusModel } from '@/entities/apparatus';
import { ATMOSPHERE } from '@/systems/gases/pressure';
import { stringGain, stringPitch, tubeGain, tubePitch } from '@/systems/waves/resonance';
import { RippleTank, WAVE_SPEED } from '@/systems/waves/RippleTank';
import { decibels, hear, soundSpeed, together, type Heard, type Tone } from '@/systems/waves/sound';
import { Apparatus, type ApparatusReading, type ModelOf, type Surroundings } from './types';

const TURN = 2 * Math.PI;

/** Un aparato que está en un sitio y puede sonar. */
export abstract class Sounding<M extends ApparatusModel = ApparatusModel> extends Apparatus<M> {
  protected position: Vec3 = [0, 0, 0];
  protected velocity: Vec3 = [0, 0, 0];
  private last: Vec3 | null = null;
  protected phase = 0;
  protected frequency = 0;
  protected strength = 0;

  /** Sigue a la pieza, y lleva la cuenta de por dónde va la onda. */
  protected follow(dt: number, world: Surroundings, offset: Vec3): void {
    const pose = compose(world.poseOf(this.entity), { position: offset, rotation: IDENTITY });
    const moved = this.last ? scale(subtract(pose.position, this.last), 1 / dt) : null;
    // De un salto no se mueve: la han cogido y puesto en otro sitio.
    this.velocity = moved && Math.hypot(...moved) < 120 ? moved : [0, 0, 0];
    this.last = pose.position;
    this.position = pose.position;
    this.phase = (this.phase + TURN * this.frequency * dt) % TURN;
  }

  get tone(): Tone | null {
    const { entity, position, velocity, frequency, strength, phase } = this;
    if (strength < 1e-5 || frequency <= 0) return null;
    return { id: entity.id, position, velocity, frequency, strength, phase };
  }
}

/** Sin aire no hay sonido, y con poco, poco. */
const carries = (world: Surroundings, point: Vec3) =>
  Math.min(1, world.pressureAt(point) / ATMOSPHERE);

/** Lo que llega a un punto de todo lo que suena, menos de sí mismo. */
export function soundsAt(
  world: Surroundings,
  apparatus: readonly Apparatus[],
  point: Vec3,
  velocity: Vec3 = [0, 0, 0],
  own?: Apparatus,
): readonly Heard[] {
  const here = carries(world, point);
  const tones = apparatus.flatMap((other) => {
    const tone = other !== own && other instanceof Sounding ? other.tone : null;
    if (!tone) return [];
    const strength = tone.strength * here * carries(world, tone.position);
    return strength > 1e-6 ? [{ ...tone, strength }] : [];
  });
  return hear(tones, point, velocity, soundSpeed(world.rules.temperature));
}

/** Pa a un metro de un diapasón recién golpeado sobre su caja, y s que le duran. */
const STRUCK = 0.07;
const RINGS = 4.5;
/** Hasta dónde vibra por cada Pa que le llega con su misma nota, y respecto a quien lo mueve. */
const CATCHES = 3;
const COPIES = 0.6;

/** Diapasón: siempre la misma nota. Si le llega esa misma, se pone a sonar solo. */
export class Fork extends Sounding<ModelOf<'fork'>> {
  /** De 0 a 1. */
  swing = 0;
  private wasHit = false;

  step(dt: number, world: Surroundings, others: readonly Apparatus[]): void {
    const { pitch, reach } = this.model;
    this.frequency = pitch;
    this.follow(dt, world, [0, reach, 0]);
    const isHit = world.controlOf(this.entity) > 0.5;
    if (isHit && !this.wasHit) this.swing = 1;
    this.wasHit = isHit;
    this.swing *= Math.exp(-dt / RINGS);
    let pull = 0;
    for (const tone of soundsAt(world, others, this.position, this.velocity, this)) {
      const off = TURN * (tone.frequency - pitch) * RINGS;
      // Nunca tanto como quien lo mueve: si no, dos iguales se animarían sin fin.
      const most = Math.min(CATCHES * tone.peak, (COPIES * tone.strength) / STRUCK);
      pull += most / (1 + off * off);
    }
    this.swing += (pull * dt) / RINGS;
    this.swing = Math.min(1, this.swing);
    this.strength = STRUCK * this.swing;
  }

  get reading(): ApparatusReading {
    return {
      quantities: [
        { key: 'frequency', label: 'Nota', value: this.model.pitch, unit: 'Hz', digits: 4 },
        { key: 'swing', label: 'Vibra', value: this.swing * 100, unit: '%' },
      ],
    };
  }
}

/** Pa de pico a un metro: unos 74 dB. */
const SPEAKER = 0.14;

/** Altavoz con un generador: la nota que se le pida. */
export class Speaker extends Sounding<ModelOf<'speaker'>> {
  private speed = soundSpeed(20);

  step(dt: number, world: Surroundings): void {
    this.speed = soundSpeed(world.rules.temperature);
    this.frequency = world.controlOf(this.entity);
    this.strength = this.frequency > 0 ? (SPEAKER * this.model.level) / 100 : 0;
    this.follow(dt, world, [0, 0, this.model.face]);
  }

  /** Por dónde va su cono, de −1 a 1. */
  get push(): number {
    return this.strength > 0 ? Math.sin(this.phase) : 0;
  }

  get reading(): ApparatusReading {
    const { frequency } = this;
    return {
      quantities: [
        { key: 'frequency', label: 'Nota', value: frequency, unit: 'Hz', digits: 4 },
        {
          key: 'wave',
          label: 'Longitud de onda',
          value: frequency > 0 ? (this.speed / frequency) * 100 : null,
          unit: 'cm',
        },
      ],
      ...(frequency > 0 ? {} : { status: 'Callado' }),
    };
  }
}

/** ms que caben en la pantalla, y puntos que se dibujan. */
const SHOWN = 10;
const POINTS = 90;

/** Micrófono con su osciloscopio. */
export class Microphone extends Sounding<ModelOf<'microphone'>> {
  private heard: readonly Heard[] = [];

  step(dt: number, world: Surroundings, others: readonly Apparatus[]): void {
    this.follow(dt, world, this.model.tip);
    this.heard = soundsAt(world, others, this.position, this.velocity, this);
  }

  get reading(): ApparatusReading {
    const { heard } = this;
    const loudest = heard.reduce<Heard | null>(
      (most, tone) => (most && most.peak >= tone.peak ? most : tone),
      null,
    );
    const level = decibels(together(heard));
    const wave = (ms: number) =>
      heard.reduce(
        (sum, { peak, phase, frequency }) =>
          sum + peak * Math.sin(phase + (TURN * frequency * ms) / 1000),
        0,
      );
    return {
      quantities: [
        { key: 'level', label: 'Nivel', value: level, unit: 'dB', digits: 3 },
        {
          key: 'frequency',
          label: 'Nota más fuerte',
          value: loudest?.frequency ?? null,
          unit: 'Hz',
          digits: 4,
        },
      ],
      ...(heard.length ? {} : { status: 'Silencio' }),
      curve: {
        x: 'ms',
        y: 'Pa',
        points: Array.from({ length: POINTS }, (_, i) => {
          const ms = (i / (POINTS - 1)) * SHOWN;
          return [ms, wave(ms)] as const;
        }),
      },
    };
  }
}

/** Lo que vuelve a salir por la boca de lo que resuena dentro, en m por cada Pa. */
const LEAKS = 0.35;

/** Tubo con un émbolo: suena más cuando le cabe justo un cuarto de onda, o tres. */
export class Tube extends Sounding<ModelOf<'tube'>> {
  gain = 1;
  /** m de aire. */
  air = this.model.length;
  private speed = soundSpeed(20);
  private inside = 0;

  step(dt: number, world: Surroundings, others: readonly Apparatus[]): void {
    const { length, radius } = this.model;
    this.speed = soundSpeed(world.rules.temperature);
    this.air = (length * clamp(world.controlOf(this.entity), 2, 100)) / 100;
    this.follow(dt, world, [-length / 2, 0, 0]);
    const heard = soundsAt(
      world,
      others.filter((other) => !(other instanceof Tube)),
      this.position,
      this.velocity,
      this,
    );
    const loudest = heard.reduce<Heard | null>(
      (most, tone) => (most && most.peak >= tone.peak ? most : tone),
      null,
    );
    this.frequency = loudest?.frequency ?? 0;
    this.gain = loudest ? tubeGain(loudest.frequency, this.air, radius, this.speed) : 1;
    this.inside = (loudest?.peak ?? 0) * this.gain;
    // Fuera de la resonancia no añade nada a lo que ya sonaba.
    this.strength = (loudest?.peak ?? 0) * Math.max(0, this.gain - 1.2) * radius * LEAKS;
    if (loudest) this.phase = loudest.phase - Math.PI / 2;
  }

  /** Metros de una onda ahí dentro; 0 si no suena nada. */
  get wave(): number {
    return this.frequency > 0 ? this.speed / this.frequency : 0;
  }

  get reading(): ApparatusReading {
    const { air, gain, frequency, inside, speed } = this;
    return {
      quantities: [
        { key: 'air', label: 'Largo del aire', value: air * 100, unit: 'cm', digits: 3 },
        { key: 'gain', label: 'Suena más', value: gain, unit: 'veces' },
        { key: 'level', label: 'Dentro', value: decibels(inside), unit: 'dB' },
        {
          key: 'own',
          label: 'Su nota',
          value: tubePitch(air, this.model.radius, speed),
          unit: 'Hz',
          digits: 4,
        },
      ],
      ...(frequency > 0
        ? gain > 8
          ? { status: '¡Resuena!' }
          : {}
        : { status: 'Pon un altavoz en su boca' }),
    };
  }
}

/** Cuerda con un vibrador en un extremo. */
export class VibratingString extends Apparatus<ModelOf<'string'>> {
  frequency = 0;
  /** m que se aparta donde más, y medias ondas que le caben. */
  amplitude = 0;
  loops = 0;
  private tension = 0;

  step(dt: number, world: Surroundings): void {
    const { length, density, tension } = this.model;
    this.frequency = world.controlOf(this.entity);
    this.tension = tension;
    this.loops = this.frequency / stringPitch(length, tension, density);
    const wanted = this.frequency > 0 ? length * 0.0024 * stringGain(this.loops) : 0;
    // Tarda en llegar a su sitio, como cualquier columpio.
    this.amplitude += (wanted - this.amplitude) * Math.min(1, dt * 3);
  }

  get reading(): ApparatusReading {
    const { length, density } = this.model;
    const own = stringPitch(length, this.tension || this.model.tension, density);
    const near = Math.round(this.loops);
    const isTuned = near > 0 && Math.abs(this.loops - near) < 0.03;
    return {
      quantities: [
        { key: 'frequency', label: 'Frecuencia', value: this.frequency, unit: 'Hz', digits: 4 },
        { key: 'amplitude', label: 'Se aparta', value: this.amplitude * 1000, unit: 'mm' },
        { key: 'loops', label: 'Vientres', value: isTuned ? near : null, unit: '' },
        { key: 'speed', label: 'Velocidad de la onda', value: 2 * length * own, unit: 'm/s' },
      ],
      ...(this.frequency <= 0
        ? { status: 'Parada' }
        : isTuned
          ? { status: `Resuena: ${near} ${near === 1 ? 'vientre' : 'vientres'}` }
          : {}),
    };
  }
}

/** Cubeta de ondas. */
export class Tank extends Apparatus<ModelOf<'tank'>> {
  water = this.fill();
  private frequency = 0;

  private fill(): RippleTank {
    return new RippleTank(this.model.scene, this.model.cell);
  }

  step(dt: number, world: Surroundings): void {
    const { scene, cell } = this.model;
    if (this.water.scene !== scene || this.water.cell !== cell) this.water = this.fill();
    this.frequency = world.controlOf(this.entity);
    this.water.step(Math.min(dt, 1 / 30), this.frequency);
  }

  get reading(): ApparatusReading {
    const { frequency } = this;
    return {
      quantities: [
        { key: 'frequency', label: 'Frecuencia', value: frequency, unit: 'Hz' },
        {
          key: 'wave',
          label: 'Longitud de onda',
          value: frequency > 0 ? (WAVE_SPEED / frequency) * 100 : null,
          unit: 'cm',
        },
        { key: 'speed', label: 'Velocidad', value: WAVE_SPEED * 100, unit: 'cm/s' },
      ],
    };
  }
}
