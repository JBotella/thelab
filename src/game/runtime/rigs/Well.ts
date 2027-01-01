import type { Vec3 } from '@/core/math';
import { watchesWell, WELL } from '@/game/level/exhibits';
import { circleSpeed, escapeSpeed, fall, KMS, pathOf, type Flyer } from '@/systems/astronomy/well';
import {
  action,
  after,
  digits,
  range,
  unit,
  type Rig,
  type RigReading,
  type RigSetting,
} from './Rig';

const STARS = [
  { name: 'Como el Sol', mass: 1, color: '#ffd76a' },
  { name: 'El doble de masa', mass: 2, color: '#fff1d0' },
  { name: 'La mitad de masa', mass: 0.5, color: '#ff9a5c' },
] as const;
/** km/s. */
const SPEEDS = [5, 10, 15, 20, 25, 29.8, 34, 38, 41, 43, 50] as const;
/** Años por segundo. */
const PACE = 1 / 7;
/** UA a las que ya se ha quemado, y a las que se sale del pozo. */
const BURNS = 0.045;
const EDGE = WELL.radius / WELL.unit;
const START = 1;
const STEPS = 220;
const TRAIL = 1400;

/** Un planeta lanzado de lado alrededor de una estrella. La hondura del pozo es su energía. */
export class Well implements Rig {
  star: { readonly name: string; readonly mass: number; readonly color: string } = STARS[0];
  /** km/s a los que sale. */
  private launch = 29.8;
  planet: Flyer | null = null;
  /** Por dónde ha pasado, en UA. */
  trail: (readonly [number, number])[] = [];
  private years = 0;
  private outcome: string | null = null;
  /** Sube con cada lanzamiento. */
  shots = 0;

  /** Va más deprisa de lo que hace falta para no volver, y ya ha salido del pozo. */
  get hasEscaped(): boolean {
    return this.outcome !== null && this.launch > escapeSpeed(START, this.star.mass);
  }
  /** Días de una vuelta, si ya ha dado una. */
  get lapDays(): number | null {
    const { period } = pathOf(START, this.launch, this.star.mass);
    return this.planet && !this.outcome && this.years > period ? period * 365.25 : null;
  }

  step(dt: number): void {
    if (!this.planet || this.outcome) return;
    const step = (dt * PACE) / STEPS;
    for (let i = 0; i < STEPS; i++) {
      this.planet = fall(this.planet, this.star.mass, step);
      const away = Math.hypot(this.planet.x, this.planet.z);
      if (away < BURNS) {
        this.outcome = 'Ha caído en la estrella: iba demasiado despacio.';
        break;
      }
      if (away > EDGE) {
        const isFree = this.launch > escapeSpeed(START, this.star.mass);
        this.outcome = isFree
          ? 'Se ha escapado: no vuelve nunca.'
          : `Se sale del pozo, pero volvería: llega a ${digits(pathOf(START, this.launch, this.star.mass).far, 1)} UA.`;
        break;
      }
    }
    this.years += dt * PACE;
    if (this.trail.length < TRAIL) this.trail.push([this.planet.x, this.planet.z]);
  }

  act(command: string): string | null {
    if (command === 'launch') {
      this.reset();
      this.planet = { x: START, z: 0, vx: 0, vz: -this.launch / KMS };
      this.trail = [[START, 0]];
      this.shots++;
      return null;
    }
    this.reset();
    if (command === 'star') {
      this.star = after<Well['star']>(STARS, this.star);
      return `Estrella: ${this.star.name.toLowerCase()}.`;
    }
    const { launch } = this;
    this.launch =
      (command === 'faster'
        ? SPEEDS.find((one) => one > launch)
        : SPEEDS.findLast((one) => one < launch)) ?? launch;
    return `Saldrá a ${digits(this.launch, this.launch % 1 ? 1 : 0)} km/s.`;
  }

  settings(): readonly RigSetting[] {
    return [
      action('Lanzar', 'launch'),
      range('Sale a', this.launch, [1, 70, 0.1], unit('km/s', 1), (launch) => {
        this.reset();
        this.launch = launch;
      }),
      range(
        'Masa de la estrella',
        this.star.mass,
        [0.1, 4, 0.1],
        (mass) => `${digits(mass, 1)} soles`,
        (mass) => {
          this.reset();
          const known = STARS.find((one) => one.mass === mass);
          // Las que pesan más están más calientes, y son más blancas.
          const color = mass < 0.8 ? '#ff9a5c' : mass < 1.5 ? '#ffd76a' : '#fff1d0';
          this.star = known ?? { name: `Estrella de ${digits(mass, 1)} soles`, mass, color };
        },
      ),
    ];
  }

  reset(): void {
    this.planet = null;
    this.trail = [];
    this.years = 0;
    this.outcome = null;
  }
  watches(eye: Vec3): boolean {
    return watchesWell(eye);
  }

  read(): RigReading {
    const { planet, star, years } = this;
    const path = pathOf(START, this.launch, star.mass);
    const now = planet && Math.hypot(planet.vx, planet.vz) * KMS;
    const isRound = path.far / path.near < 1.03;
    const verdict =
      this.outcome ??
      (this.lapDays !== null
        ? `${isRound ? 'Órbita casi redonda' : 'Órbita alargada'}: una vuelta cada ${digits(path.period * 365.25)} días.`
        : undefined);
    return {
      title: star.name,
      rows: [
        ['Sale a', `${digits(this.launch, 1)} km/s, a 1 UA`],
        ['Para ir en redondo', `${digits(circleSpeed(START, star.mass), 1)} km/s`],
        ['Para no volver', `${digits(escapeSpeed(START, star.mass), 1)} km/s`],
        ...(planet
          ? ([
              ['Va a', `${digits(now!, 1)} km/s`],
              ['A la estrella', `${digits(Math.hypot(planet.x, planet.z), 2)} UA`],
              ['Han pasado', `${digits(years * 365.25)} días`],
            ] as const)
          : []),
      ],
      ...(verdict && { verdict }),
      note: 'Cae todo el rato, pero va tan deprisa de lado que no llega. Cerca corre y lejos se frena. 1 UA son 150 millones de km: lo que hay de la Tierra al Sol.',
    };
  }
}

/** m por debajo del borde a esas UA: la forma del potencial, 1/r, cortada antes del centro. */
export const depthAt = (away: number, mass: number): number =>
  Math.min(0.86, 0.1 * mass * (1 / Math.max(away, 0.02) - 1 / EDGE));
