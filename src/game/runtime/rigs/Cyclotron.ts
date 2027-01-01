import type { Vec3 } from '@/core/math';
import { CYCLOTRON, watchesCyclotron } from '@/game/level/cyclotron';
import {
  accelerate,
  cyclotronFrequency,
  PROJECTILES,
  speedOf,
  spiral,
  type Flight,
} from '@/systems/quantum/cyclotron';
import {
  action,
  after,
  choice,
  digits,
  nextIn,
  range,
  unit,
  type Rig,
  type RigReading,
  type RigSetting,
} from './Rig';

const FIELDS = [0.3, 0.5, 0.8, 1.2] as const;
const VOLTS = [0.05, 0.1, 0.2, 0.5] as const;
const TUNES = [0, -0.01, -0.02, 0.02] as const;
/** s que se tarda en ver la espiral entera, y s que se queda después. */
const SHOWS = 7;
const STAYS = 5;
const STEPS = 24;

/** Partículas que dan vueltas en un imán y ganan un empujón cada media vuelta. */
export class Cyclotron implements Rig {
  projectile = PROJECTILES[0]!;
  /** T, MV en cada paso, y lo que se aparta la frecuencia. */
  field = 0.5;
  volts = 0.2;
  detune = 0;
  /** s desde que se soltaron; null si no hay nada dando vueltas. */
  age: number | null = null;
  private flight: Flight | null = null;
  /** El camino, en m desde el centro. */
  path: readonly (readonly [number, number])[] = [];
  /** Sube con cada disparo. */
  shots = 0;

  /** Parte del camino recorrido, de 0 a 1. */
  get progress(): number {
    return this.age === null ? 0 : Math.min(1, this.age / SHOWS);
  }
  /** MeV con los que acaban. */
  get energy(): number {
    return this.flight?.laps.at(-1)?.energy ?? 0;
  }
  get hasHit(): boolean {
    return this.progress === 1 && (this.flight?.escapes ?? false);
  }
  /** Va de −1 a 1: cuál de las dos mitades tira ahora. */
  get voltage(): number {
    if (this.age === null || this.progress === 1 || !this.flight) return 0;
    return Math.cos(this.progress * this.flight.laps.length * Math.PI);
  }

  step(dt: number): void {
    if (this.age === null) return;
    this.age += dt;
    if (this.age > SHOWS + STAYS) this.age = null;
  }

  get hums() {
    if (this.age === null) return [];
    const at: Vec3 = [CYCLOTRON.x, 1, CYCLOTRON.z];
    return [{ at, level: 0.35, pitch: 90 + 60 * this.field }];
  }

  act(command: string): string | null {
    switch (command) {
      case 'start':
        this.flight = accelerate({
          ...{ projectile: this.projectile, field: this.field, volts: this.volts },
          ...{ radius: CYCLOTRON.radius, detune: this.detune },
        });
        this.path = spiral(this.flight, STEPS);
        this.age = 0;
        this.shots++;
        return null;
      case 'kind':
        this.projectile = after(PROJECTILES, this.projectile);
        this.reset();
        return `${this.projectile.name}.`;
      case 'field':
        this.field = nextIn(FIELDS, this.field);
        this.reset();
        return `Imán de ${digits(this.field, 1)} T.`;
      case 'volts':
        this.volts = nextIn(VOLTS, this.volts);
        this.reset();
        return `${digits(this.volts * 1000)} kV en cada paso.`;
      default:
        this.detune = nextIn(TUNES, this.detune);
        this.reset();
        return this.detune === 0
          ? 'La frecuencia que les toca estando quietas.'
          : `Frecuencia: un ${digits(Math.abs(this.detune) * 100)} % ${this.detune > 0 ? 'más' : 'menos'}.`;
    }
  }

  settings(): readonly RigSetting[] {
    const then = (change: () => void) => {
      change();
      this.reset();
    };
    return [
      action('Soltar partículas', 'start'),
      choice('Partículas', PROJECTILES, this.projectile.name, (one) =>
        then(() => (this.projectile = one)),
      ),
      range('Imán', this.field, [0.1, 1.5, 0.01], unit('T', 2), (field) =>
        then(() => (this.field = field)),
      ),
      range('Empujón', this.volts, [0.05, 1, 0.01], unit('kV', 0, 1000), (volts) =>
        then(() => (this.volts = volts)),
      ),
      range(
        'Frecuencia',
        this.detune,
        [-0.05, 0.05, 0.001],
        (by) => `${by > 0 ? '+' : ''}${digits(by * 100, 1)} %`,
        (detune) => then(() => (this.detune = detune)),
        'Lo que se aparta de la que les toca yendo despacio.',
      ),
    ];
  }

  reset(): void {
    this.age = null;
    this.flight = null;
    this.path = [];
  }

  watches(eye: Vec3): boolean {
    return watchesCyclotron(eye);
  }

  read(): RigReading {
    const { projectile, flight, progress } = this;
    const hertz = cyclotronFrequency(projectile, this.field) * (1 + this.detune);
    const laps = flight?.laps ?? [];
    const now = laps[Math.min(laps.length - 1, Math.floor(progress * laps.length))];
    const done = flight && (progress === 1 || this.age === null);
    const energy = now?.energy ?? 0;
    const verdict = !done
      ? undefined
      : flight.escapes
        ? `Salen con ${digits(energy, 1)} MeV, en ${digits(flight.lasts * 1e6, 1)} µs.${
            projectile === PROJECTILES[0] && energy > 7
              ? ' Con eso ya se fabrica flúor-18 para los escáneres PET.'
              : ''
          }`
        : 'Han perdido el paso: los empujones les llegan a destiempo y ya las frenan.';
    return {
      title: `${projectile.name}, ${digits(this.field, 2)} T`,
      rows: [
        ['Empujón', `${digits(this.volts * 1000)} kV cada media vuelta`],
        ['Frecuencia', `${digits(hertz / 1e6, 2)} MHz`],
        ...(now
          ? ([
              ['Vueltas', digits(now.half / 2)],
              ['Energía', `${digits(energy, 2)} MeV`],
              ['Velocidad', `${digits(speedOf(projectile, energy) * 100, 1)} % de la luz`],
            ] as const)
          : []),
      ],
      chart: {
        label: 'Energía según las vueltas',
        x: 'vueltas',
        y: 'MeV',
        lines: [
          laps
            .slice(0, Math.ceil(progress * laps.length))
            .map(({ half, energy: one }) => [half / 2, one] as const),
        ],
      },
      ...(verdict && { verdict }),
      note: 'El voltaje solo decide en cuántas vueltas llegan. La energía la ponen el imán y el tamaño. Muy deprisa pesan más y se retrasan: prueba entonces con más voltaje o menos frecuencia.',
    };
  }
}
