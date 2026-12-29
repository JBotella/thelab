import { clamp, compose, IDENTITY, invert, rotate, type Vec3 } from '@/core/math';
import { EARTH } from '@/systems/magnetism/poles';
import { Apparatus, type ApparatusReading, type ModelOf, type Surroundings } from './types';

/** T del campo de la Tierra en horizontal: con él, la aguja va y viene cada segundo y medio. */
const EARTH_FLAT = Math.hypot(EARTH[0], EARTH[2]);
const SWING = (2 * Math.PI) / 1.5;
/** Parte de lo que se mueve que pierde por segundo: va en aceite, como las de verdad. */
const OIL = 3.2;
/** Vueltas por segundo como mucho: junto a un imán fuerte vibraría más deprisa de lo que se ve. */
const FASTEST = 12;
const SUBSTEPS = 4;

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

export class Compass extends Apparatus<ModelOf<'compass'>> {
  /** rad de la aguja en su esfera: 0 hacia −Z de la pieza, y crece hacia +X. */
  angle = 0;
  private spin = 0;
  private strength = EARTH_FLAT;
  private heading = 0;
  private settled = false;

  step(dt: number, world: Surroundings): void {
    const pose = world.poseOf(this.entity);
    const field = world.fieldAt(pose.position, this.entity.id);
    const [x, , z] = rotate(invert(pose.rotation), field);
    this.strength = Math.hypot(x, z);
    const target = Math.atan2(x, -z);
    // Al ponerla ya está quieta.
    if (!this.settled) [this.angle, this.settled] = [target, true];
    const pull = SWING ** 2 * clamp(this.strength / EARTH_FLAT, 0, (FASTEST * 1.5) ** 2);
    const h = dt / SUBSTEPS;
    for (let i = 0; i < SUBSTEPS; i++) {
      const damping = OIL + Math.sqrt(pull) * 0.15;
      this.spin += (-pull * Math.sin(this.angle - target) - damping * this.spin) * h;
      this.angle = wrap(this.angle + this.spin * h);
    }
    const flat = Math.atan2(field[0], -field[2]);
    this.heading = ((flat * 180) / Math.PI + 360) % 360;
  }

  get reading(): ApparatusReading {
    return {
      quantities: [
        {
          key: 'heading',
          label: 'Se aparta del norte',
          value: Math.min(this.heading, 360 - this.heading),
          unit: '°',
          digits: 3,
        },
        { key: 'field', label: 'Campo horizontal', value: this.strength, unit: 'T' },
      ],
    };
  }
}

/** No mide: enseña hacia dónde va el campo en cada sitio. Lo dibuja el visor. */
export class Filings extends Apparatus<ModelOf<'filings'>> {
  private field: number | null = null;

  step(_: number, world: Surroundings): void {
    this.field = Math.hypot(...world.fieldAt(world.poseOf(this.entity).position, this.entity.id));
  }

  get reading(): ApparatusReading {
    return {
      quantities: [{ key: 'field', label: 'Campo en el centro', value: this.field, unit: 'T' }],
    };
  }
}

export class Teslameter extends Apparatus<ModelOf<'teslameter'>> {
  private field: Vec3 = [0, 0, 0];

  step(_: number, world: Surroundings): void {
    const pose = world.poseOf(this.entity);
    const tip = compose(pose, { position: this.model.tip, rotation: IDENTITY }).position;
    this.field = rotate(invert(pose.rotation), world.fieldAt(tip, this.entity.id));
  }

  get reading(): ApparatusReading {
    const [x, y, z] = this.field;
    return {
      quantities: [
        { key: 'field', label: 'Campo', value: Math.hypot(x, y, z), unit: 'T' },
        { key: 'along', label: 'Hacia la punta', value: x, unit: 'T' },
        { key: 'up', label: 'Hacia arriba', value: y, unit: 'T' },
        { key: 'side', label: 'Hacia el frente', value: z, unit: 'T' },
      ],
    };
  }
}
