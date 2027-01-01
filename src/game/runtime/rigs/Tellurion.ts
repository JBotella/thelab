import type { Vec3 } from '@/core/math';
import { watchesTellurion } from '@/game/level/exhibits';
import { moonAt, nextEclipse, TILT, type MoonState } from '@/systems/astronomy/moonModel';
import { action, digits, nextIn, range, type Rig, type RigReading, type RigSetting } from './Rig';

/** Días por segundo. */
const PACES = [2, 10, 0] as const;
const PHASES = [
  'Luna nueva',
  'Creciente',
  'Cuarto creciente',
  'Gibosa creciente',
  'Luna llena',
  'Gibosa menguante',
  'Cuarto menguante',
  'Menguante',
] as const;

/** El Sol, la Tierra y la Luna, con sus vueltas: por qué hay fases y por qué casi nunca hay eclipse. */
export class Tellurion implements Rig {
  day = 0;
  /** Días por segundo. */
  private pace: number = PACES[0];
  /** Grados que se inclina la órbita de la Luna. */
  private tilt = TILT;
  /** Eclipses vistos desde que se empezó a contar. */
  seen = 0;
  private since = 0;
  private was: MoonState['eclipse'] = null;

  /** Días que se lleva contando. */
  get elapsed(): number {
    return this.day - this.since;
  }
  get state(): MoonState {
    return moonAt(this.day, this.tilt);
  }

  step(dt: number): void {
    this.day += this.pace * dt;
    const { eclipse } = this.state;
    if (eclipse && !this.was) this.seen++;
    this.was = eclipse;
  }

  act(command: string): string | null {
    if (command === 'pace') {
      this.pace = nextIn(PACES, this.pace);
      return this.pace === 0 ? 'Parado.' : `${this.pace} días por segundo.`;
    }
    if (command === 'tilt') {
      this.lean(this.tilt === 0 ? TILT : 0);
      return this.tilt > 0
        ? 'La Luna, con su inclinación de verdad: 5,1°.'
        : 'Como si la Luna girara en el mismo plano que la Tierra.';
    }
    const { day, kind } = nextEclipse(this.day + 3, this.tilt);
    const waited = day - this.day;
    this.day = day;
    this.pace = 0;
    return `Eclipse de ${kind === 'sun' ? 'Sol' : 'Luna'}, ${digits(waited)} días después.`;
  }

  private lean(tilt: number): void {
    this.tilt = tilt;
    this.seen = 0;
    this.since = this.day;
  }

  settings(): readonly RigSetting[] {
    return [
      action('Hasta el próximo eclipse', 'next'),
      range(
        'Deprisa',
        this.pace,
        [0, 30, 0.5],
        (days) => `${digits(days, 1)} días por s`,
        (pace) => {
          this.pace = pace;
        },
      ),
      range(
        'Inclinación de la órbita de la Luna',
        this.tilt,
        [0, 15, 0.1],
        (degrees) => `${digits(degrees, 1)}°`,
        (tilt) => this.lean(tilt),
        'La de verdad es 5,1°. Con más, menos eclipses.',
      ),
    ];
  }

  reset(): void {
    this.day = this.seen = this.since = 0;
    this.pace = PACES[0];
  }
  watches(eye: Vec3): boolean {
    return watchesTellurion(eye);
  }

  read(): RigReading {
    const { phase, lit, height, eclipse } = this.state;
    const name = PHASES[Math.round(phase / 45) % 8]!;
    return {
      title: eclipse ? `Eclipse de ${eclipse === 'sun' ? 'Sol' : 'Luna'}` : name,
      rows: [
        ['Día', digits(this.day)],
        ['Iluminada', `${digits(lit * 100)} %`],
        [
          'Sobre el plano de la Tierra',
          Math.abs(height) < 0.05
            ? 'justo en él'
            : `${digits(Math.abs(height), 1)}° por ${height > 0 ? 'encima' : 'debajo'}`,
        ],
        ['Eclipses vistos', `${this.seen} en ${digits(this.elapsed / 365.25, 1)} años`],
      ],
      ...(eclipse && {
        verdict:
          eclipse === 'sun'
            ? 'La Luna se pone justo delante del Sol, y su sombra toca la Tierra.'
            : 'La Tierra le tapa el Sol a la Luna, que se ve roja por la luz que dobla nuestro aire.',
      }),
      note: 'Casi todos los meses la Luna pasa por encima o por debajo de la línea. Quítale la inclinación y habrá dos eclipses al mes. Maqueta sin escala y con órbitas redondas: las fechas no son las de verdad.',
    };
  }
}
