import type { Vec3 } from '@/core/math';
import { REACTOR, watchesReactor } from '@/game/level/reactor';
import {
  burn,
  currentOf,
  MEGADEGREES,
  MOST_PRESSURE,
  mostDensity,
  type Plasma,
  type Tokamak,
} from '@/systems/quantum/tokamak';
import {
  action,
  after,
  digits,
  nextIn,
  range,
  unit,
  type Rig,
  type RigReading,
  type RigSetting,
} from './Rig';

const SIZES = [
  { name: 'Este tokamak', major: REACTOR.major },
  { name: 'Como el JET', major: 2.96 },
  { name: 'Como ITER', major: 6.2 },
] as const;
const FIELDS = [2, 3.5, 5.3, 9] as const;
/** MW. */
const POWERS = [2, 10, 25, 50] as const;
/** Parte del gas a la que se apaga. */
const GASES = [0.5, 0.85, 1.1] as const;
/** s que tarda en entrar el gas, y s que dura el pulso. */
const FILLS = 4;
const PULSE = 40;
const COLD: Plasma = { heat: 0.02, fusion: 0, holds: 0, pressure: 0 };

/** Un anillo de plasma sujeto por imanes: se calienta hasta que los núcleos se funden. */
export class Reactor implements Rig {
  size: { readonly name: string; readonly major: number } = SIZES[0];
  /** T, MW y parte del gas que aguanta. */
  field = 3.5;
  power = 2;
  gas = 0.5;
  isOn = false;
  plasma = COLD;
  /** s encendido. */
  age = 0;
  /** Lo que queda del fogonazo al romperse, de 1 a 0. Y cuántas veces se ha roto. */
  flash = 0;
  breaks = 0;
  private best = 0;
  private reason: string | null = null;
  private history: (readonly [number, number])[] = [];

  private get machine(): Tokamak {
    return { major: this.size.major, field: this.field };
  }
  /** Parte del gas que ya ha entrado. */
  private get filled(): number {
    return Math.min(1, 0.15 + this.age / FILLS);
  }
  private get density(): number {
    return this.gas * this.filled * mostDensity(this.machine);
  }
  /** Veces que devuelve lo que se le mete. */
  get gain(): number {
    return this.plasma.fusion / this.power;
  }
  /** Cuánto brilla, de 0 a 1. */
  get glow(): number {
    return this.isOn ? Math.min(1, this.age * 1.5) : 0;
  }

  step(dt: number): void {
    this.flash = Math.max(0, this.flash - dt * 2.5);
    if (!this.isOn) return;
    this.age += dt;
    this.plasma = burn(this.machine, this.density, this.power, this.plasma.heat, dt);
    this.best = Math.max(this.best, this.gain);
    if (this.age > this.history.length * 0.25)
      this.history.push([this.age, this.plasma.heat * MEGADEGREES]);
    if (this.gas * this.filled > 1)
      this.disrupt('Demasiado gas: el borde se enfría y el plasma se apaga de golpe.');
    else if (this.plasma.pressure > MOST_PRESSURE)
      this.disrupt('Demasiada presión para ese imán: el plasma se retuerce y toca la pared.');
    else if (this.age > PULSE) {
      this.isOn = false;
      this.reason = this.summary;
    }
  }

  private disrupt(reason: string): void {
    this.isOn = false;
    this.flash = 1;
    this.breaks++;
    this.reason = reason;
  }

  private get summary(): string {
    const { best } = this;
    if (best >= 5)
      return `Devuelve ${digits(best, 1)} veces lo que se le mete: casi se calienta solo.`;
    if (best >= 1)
      return `Devuelve ${digits(best, 1)} veces lo que se le mete. Ya gana, pero no para una central.`;
    return `Solo devuelve el ${digits(best * 100, best < 0.1 ? 2 : 0)} % de lo que se le mete.`;
  }

  get hums() {
    if (!this.isOn) return [];
    const at: Vec3 = [REACTOR.x, REACTOR.y, REACTOR.z];
    return [{ at, level: 0.45, pitch: 70 + 12 * this.field }];
  }

  act(command: string): string | null {
    if (command === 'start') {
      if (this.isOn) {
        this.isOn = false;
        this.reason = this.summary;
        return 'Plasma apagado.';
      }
      this.reset();
      this.isOn = true;
      return null;
    }
    if (command === 'power') {
      // El calor se cambia en marcha.
      this.power = nextIn(POWERS, this.power);
      return `Se calienta con ${this.power} MW.`;
    }
    this.reset();
    switch (command) {
      case 'field':
        this.field = nextIn(FIELDS, this.field);
        return `Imán de ${digits(this.field, 1)} T.`;
      case 'gas':
        this.gas = nextIn(GASES, this.gas);
        return `Gas: el ${digits(this.gas * 100)} % de lo que aguanta.`;
      default:
        this.size = after<Reactor['size']>(SIZES, this.size);
        return `${this.size.name}: ${digits(this.size.major, 1)} m de radio.`;
    }
  }

  settings(): readonly RigSetting[] {
    const then = (change: () => void) => {
      change();
      this.reset();
    };
    return [
      action(this.isOn ? 'Apagar' : 'Encender', 'start'),
      range(
        'Radio del anillo',
        this.size.major,
        [0.5, 9, 0.1],
        unit('m', 1),
        (major) =>
          then(() => {
            const known = SIZES.find((one) => Math.abs(one.major - major) < 0.05);
            this.size = known ?? { name: 'Tokamak a medida', major };
          }),
        'El JET medía 3; ITER, 6,2. El de la sala se ve siempre igual.',
      ),
      range('Imán', this.field, [1, 14, 0.1], unit('T', 1), (field) =>
        then(() => (this.field = field)),
      ),
      range('Calor que se le mete', this.power, [1, 150, 1], unit('MW'), (power) => {
        this.power = power;
      }),
      range(
        'Gas',
        this.gas,
        [0.1, 1.3, 0.01],
        unit('%', 0, 100),
        (gas) => then(() => (this.gas = gas)),
        'De lo que aguanta: por encima de 100 %, el plasma se apaga.',
      ),
    ];
  }

  reset(): void {
    this.isOn = false;
    this.plasma = COLD;
    this.age = this.best = this.flash = 0;
    this.reason = null;
    this.history = [];
  }

  watches(eye: Vec3): boolean {
    return watchesReactor(eye);
  }

  read(): RigReading {
    const { plasma, machine, reason } = this;
    const small = (value: number) => digits(value, value < 10 ? 2 : 0);
    return {
      title: `${this.size.name}, ${digits(this.field, 1)} T`,
      rows: [
        ['Se calienta con', `${digits(this.power)} MW`],
        ['Gas', `${digits(this.gas * 100)} % del tope`],
        ['Corriente', `${digits(currentOf(machine), 1)} MA`],
        ...(this.history.length > 0
          ? ([
              ['Temperatura', `${digits(plasma.heat * MEGADEGREES)} millones de °C`],
              ['Guarda el calor', `${digits(plasma.holds, 2)} s`],
              ['Presión', `${digits((plasma.pressure / MOST_PRESSURE) * 100)} % del límite`],
              ['Fusión', `${small(plasma.fusion)} MW`],
              ['Devuelve', `${digits(this.gain, 2)} de lo que entra`],
            ] as const)
          : []),
      ],
      chart: { label: 'Temperatura', x: 's', y: 'millones de °C', lines: [this.history] },
      ...(reason && { verdict: reason }),
      note: 'El centro del Sol está a 15 millones de grados: aquí hace falta diez veces más, porque hay mucha menos presión. Cuanto más grande y más imán, más tarda en escaparse el calor.',
    };
  }
}
