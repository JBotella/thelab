import type { Vec3 } from '@/core/math';
import { SHOCK_TUBE, watchesShockTube } from '@/game/level/shockTube';
import {
  AIR,
  HELIUM,
  machOf,
  shockStrength,
  ShockTube,
  soundOf,
  type Gas,
} from '@/systems/fluids/shockTube';
import {
  action,
  after,
  choice,
  digits,
  nextIn,
  range,
  type Rig,
  type RigReading,
  type RigSetting,
} from './Rig';

interface Harm {
  /** kPa a partir de los que pasa. */
  readonly from: number;
  readonly what: string;
}
export interface Subject {
  readonly name: string;
  readonly looks: 'window' | 'laminated' | 'bricks' | 'person';
  /** De menos a más. Solo cuenta el último al que llega. */
  readonly harms: readonly Harm[];
  readonly safe: string;
}
export const SUBJECTS: readonly Subject[] = [
  {
    name: 'Cristal de ventana',
    looks: 'window',
    harms: [{ from: 7, what: 'El cristal ha saltado en cuchillos.' }],
    safe: 'El cristal aguanta.',
  },
  {
    name: 'Cristal laminado',
    looks: 'laminated',
    harms: [
      { from: 20, what: 'Se ha roto, pero el plástico de dentro sujeta los trozos.' },
      { from: 70, what: 'Se ha soltado del marco entero.' },
    ],
    safe: 'El laminado aguanta.',
  },
  {
    name: 'Muro de ladrillo',
    looks: 'bricks',
    harms: [{ from: 50, what: 'El muro se ha venido abajo.' }],
    safe: 'El muro aguanta.',
  },
  {
    name: 'Maniquí',
    looks: 'person',
    harms: [
      { from: 35, what: 'Se le rompería algún tímpano.' },
      { from: 100, what: 'Sin tímpanos, y con los pulmones tocados.' },
      { from: 400, what: 'Para la mayoría de la gente sería mortal.' },
    ],
    safe: 'Un buen susto, y nada más.',
  },
];
/** Atmósferas, contando la de la sala. */
const RATIOS = [1.2, 1.05, 2, 3.5, 10] as const;
/** s de verdad por cada segundo que se ve, y s de verdad que se siguen. */
export const SHOCK_SLOWED = 1 / 400;
const LASTS = 0.02;
const LENGTH = SHOCK_TUBE.mouth - SHOCK_TUBE.from;

/** Un tubo con una membrana: al romperse, el gas a presión lanza una onda de choque. */
export class Shock implements Rig {
  gas: Gas = AIR;
  /** Atmósferas a las que se pone el gas. */
  ratio: number = RATIOS[0];
  subject = SUBJECTS[0]!;
  tube: ShockTube | null = null;
  /** kPa de más, lo que más ha llegado al blanco. */
  peak = 0;
  /** Sube con cada disparo. */
  shots = 0;
  /** s de los que se ven desde que se rompió el blanco; null, entero. */
  broken: number | null = null;
  private record: (readonly [number, number])[] = [];

  /** Nivel de daño: 0, ninguno. */
  get harm(): number {
    return this.subject.harms.filter(({ from }) => this.peak >= from).length;
  }

  private get pressure(): string {
    return this.ratio.toLocaleString('es');
  }

  step(dt: number): void {
    if (this.broken !== null) this.broken += dt;
    const { tube } = this;
    if (!tube || tube.time > LASTS) return;
    tube.step(dt * SHOCK_SLOWED);
    const now = tube.atWall / 1000;
    this.record.push([tube.time * 1000, Math.max(0, now)]);
    this.peak = Math.max(this.peak, now);
    if (this.broken === null && this.harm > 0) this.broken = 0;
  }

  act(command: string): string | null {
    if (command === 'fire') {
      if (this.tube && this.tube.time < LASTS) return 'La onda aún va por el tubo.';
      this.reset();
      this.tube = new ShockTube(
        LENGTH,
        SHOCK_TUBE.membrane - SHOCK_TUBE.from,
        this.gas,
        this.ratio,
      );
      this.shots++;
      return null;
    }
    this.reset();
    switch (command) {
      case 'pressure':
        this.ratio = nextIn(RATIOS, this.ratio);
        return `${this.pressure} atmósferas.`;
      case 'gas':
        this.gas = this.gas === AIR ? HELIUM : AIR;
        return `Empuja ${this.gas.name.toLowerCase()}.`;
      default:
        this.subject = after(SUBJECTS, this.subject);
        return `${this.subject.name}.`;
    }
  }

  settings(): readonly RigSetting[] {
    const then = (change: () => void) => {
      this.reset();
      change();
    };
    return [
      action('Romper la membrana', 'fire'),
      range(
        'Presión del gas',
        this.ratio,
        [1.01, 20, 0.01],
        (value) => `${digits(value, 2)} atm`,
        (ratio) => then(() => (this.ratio = ratio)),
        'Contando la de la sala, que es 1.',
      ),
      choice('Gas que empuja', [AIR, HELIUM], this.gas.name, (gas) => then(() => (this.gas = gas))),
      choice('Qué recibe la onda', SUBJECTS, this.subject.name, (one) =>
        then(() => (this.subject = one)),
      ),
    ];
  }

  reset(): void {
    this.tube = null;
    this.peak = 0;
    this.broken = null;
    this.record = [];
  }

  watches(eye: Vec3): boolean {
    return watchesShockTube(eye);
  }

  read(): RigReading {
    const { tube, subject, harm } = this;
    const mach = machOf(shockStrength(this.gas, this.ratio));
    const hasArrived = this.peak > 1;
    const verdict = !hasArrived
      ? undefined
      : harm > 0
        ? subject.harms[harm - 1]!.what
        : tube && tube.time > LASTS * 0.6
          ? subject.safe
          : undefined;
    return {
      title: subject.name,
      rows: [
        ['Empuja', `${this.gas.name.toLowerCase()} a ${this.pressure} atm`],
        ...(tube
          ? ([
              ['La onda va a', `Mach ${digits(mach, 2)}, ${digits(mach * soundOf(AIR))} m/s`],
              ['Ha pasado', `${digits(tube.time * 1000, 1)} ms`],
              [
                'Golpe en el blanco',
                hasArrived ? `${digits(this.peak, this.peak < 10 ? 1 : 0)} kPa` : 'aún no llega',
              ],
              ...(hasArrived
                ? ([
                    [
                      'Como tener encima',
                      `${digits((this.peak * 1000) / 9.81 / 1000, 1)} t por m²`,
                    ],
                  ] as const)
                : []),
            ] as const)
          : []),
      ],
      chart: {
        label: 'Presión en el blanco',
        x: 'ms',
        y: 'kPa',
        lines: [hasArrived ? this.record : []],
      },
      ...(verdict && { verdict }),
      note: 'Al chocar con una pared, la onda empuja por lo menos el doble que antes de llegar. Daños orientativos, de tablas de explosiones: dependen también de cuánto dure el golpe.',
    };
  }
}
