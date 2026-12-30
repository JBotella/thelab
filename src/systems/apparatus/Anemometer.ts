import { compose, dampFactor, IDENTITY, invert, rotate, scale } from '@/core/math';
import { Apparatus, type ApparatusReading, type ModelOf, type Surroundings } from './types';

/** Veces más despacio que el viento a la que van las cazoletas. */
const SLIP = 3;
/** 1/s con que cogen velocidad las cazoletas, y con que se vuelve la veleta. */
const CATCHES = 2;
const TURNS = 3;
/** s que recuerda para la media y la racha, y cada cuántos apunta. */
const MEMORY = 60;
const EVERY = 0.5;
/** m/s por debajo de los que la veleta no se mueve. */
const STILL = 0.3;

const SIDES = [
  'norte',
  'noreste',
  'este',
  'sureste',
  'sur',
  'suroeste',
  'oeste',
  'noroeste',
] as const;

/** Anemómetro y veleta: lo que sopla, de dónde viene, y la media y la mayor racha del último minuto. */
export class Anemometer extends Apparatus<ModelOf<'anemometer'>> {
  /** rad que han girado las cazoletas, y a los que mira la veleta. */
  angle = 0;
  yaw = 0;
  private spin = 0;
  private speed = 0;
  /** Grados desde el norte, hacia el este, de donde viene; null en calma. */
  private from: number | null = null;
  private past: number[] = [];
  private wait = 0;
  private hasAir = true;

  step(dt: number, world: Surroundings): void {
    const { hub, arm } = this.model;
    const pose = world.poseOf(this.entity);
    const wind = world.windAt(compose(pose, { position: hub, rotation: IDENTITY }).position);
    this.hasAir = world.rules.air > 0;
    this.speed = Math.hypot(...wind);
    this.spin += (this.speed / SLIP / arm - this.spin) * dampFactor(CATCHES, dt);
    this.angle += this.spin * dt;
    // El norte es -Z, y el este, +X.
    this.from =
      this.speed > STILL ? ((Math.atan2(-wind[0], wind[2]) * 180) / Math.PI + 360) % 360 : null;
    const [x, , z] = rotate(invert(pose.rotation), scale(wind, -1));
    if (Math.hypot(x, z) > STILL) {
      const off = Math.atan2(x, z) - this.yaw;
      this.yaw += Math.atan2(Math.sin(off), Math.cos(off)) * dampFactor(TURNS, dt);
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait += EVERY;
    this.past = [...this.past, this.speed].slice(-MEMORY / EVERY);
  }

  get reading(): ApparatusReading {
    const { speed, from, past, hasAir } = this;
    const mean = past.reduce((sum, value) => sum + value, 0) / (past.length || 1);
    const status = !hasAir
      ? 'Sin aire no hay viento'
      : from === null
        ? 'En calma'
        : `Viene del ${SIDES[Math.round(from / 45) % 8]}`;
    return {
      quantities: [
        { key: 'speed', label: 'Viento', value: speed, unit: 'm/s', digits: 3 },
        { key: 'mean', label: 'Media de 1 min', value: mean, unit: 'm/s', digits: 3 },
        { key: 'gust', label: 'Racha mayor', value: Math.max(0, ...past), unit: 'm/s', digits: 3 },
        { key: 'from', label: 'Viene de', value: from, unit: '°', digits: 3 },
      ],
      status,
    };
  }
}
