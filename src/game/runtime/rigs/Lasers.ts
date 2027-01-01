import type { Vec3 } from '@/core/math';
import { LASERS, THROW, watchesLasers } from '@/game/level/lasers';
import { BEAM, brightness, firstMark, orders, type Target } from '@/systems/optics/diffraction';
import { after, digits, type Rig, type RigReading } from './Rig';

export const COLORS = [
  { name: 'Rojo', wavelength: 633e-9 },
  { name: 'Verde', wavelength: 532e-9 },
  { name: 'Azul', wavelength: 450e-9 },
] as const;
interface Choice {
  readonly name: string;
  readonly sizes: readonly { readonly name: string; readonly target: Target }[];
  /** Lo que se mide en la pantalla, y lo que enseña. */
  readonly mark: string;
  readonly note: string;
}
const microns = (width: number) => `${digits(width * 1000, 2)} mm`;
const CHOICES: readonly Choice[] = [
  {
    name: 'Dos rendijas',
    sizes: [1e-4, 2.5e-4, 5e-5].map((apart) => ({
      name: `a ${microns(apart)}`,
      target: { kind: 'pair', width: 2e-5, apart },
    })),
    mark: 'Una franja cada',
    note: 'La luz pasa por las dos a la vez. Donde llegan las dos ondas a la par, brilla; donde llegan al revés, luz más luz da oscuridad.',
  },
  {
    name: 'Una rendija',
    sizes: [1e-4, 5e-5, 2e-5].map((width) => ({
      name: `de ${microns(width)}`,
      target: { kind: 'slit', width },
    })),
    mark: 'Oscuro a',
    note: 'Cuanto más estrecha la rendija, más se abre la luz.',
  },
  {
    name: 'Un pelo',
    sizes: [
      { name: 'fino, de 0,05 mm', target: { kind: 'wire', width: 5e-5 } },
      { name: 'grueso, de 0,09 mm', target: { kind: 'wire', width: 9e-5 } },
    ],
    mark: 'Oscuro a',
    note: 'Un pelo dibuja lo mismo que una rendija de su grueso. Con una regla en la pantalla se mide el pelo.',
  },
  {
    name: 'Un agujero',
    sizes: [2e-4, 1e-4].map((width) => ({
      name: `de ${microns(width)}`,
      target: { kind: 'hole', width },
    })),
    mark: 'Primer anillo oscuro a',
    note: 'Por esto un telescopio grande ve más detalles: su agujero abre menos la luz.',
  },
  {
    name: 'Una red de rayas',
    sizes: [300, 600, 100].map((lines) => ({
      name: `de ${lines} por mm`,
      target: { kind: 'grating', apart: 1e-3 / lines },
    })),
    mark: 'Primer punto a',
    note: 'Cada color sale con su ángulo. Así se sabe de qué están hechas las estrellas. Un CD hace lo mismo.',
  },
  {
    name: 'Interferómetro',
    sizes: [{ name: 'de Michelson', target: { kind: 'interferometer', path: 5e-3 } }],
    mark: '',
    note: 'El haz se parte, va a dos espejos y vuelve. Cada anillo que nace son media onda de espejo. Con brazos de 4 km así, LIGO oye chocar agujeros negros.',
  },
];
/** m/s a los que se mueve el espejo. */
const CREEP = 0.25e-6;

/** Un láser, lo que se le pone delante y el dibujo que deja en la pantalla. */
export class Lasers implements Rig {
  isOn = true;
  isSmoky = true;
  color: (typeof COLORS)[number] = COLORS[0];
  private choice = CHOICES[0]!;
  private size = 0;
  /** m que se ha movido el espejo. */
  moved = 0;
  isMoving = false;

  get target(): Target {
    const { target } = this.choice.sizes[this.size]!;
    return target.kind === 'interferometer'
      ? { ...target, path: target.path + this.moved }
      : target;
  }

  step(dt: number): void {
    if (this.isMoving) this.moved += CREEP * dt;
  }

  act(command: string): string | null {
    switch (command) {
      case 'start':
        this.isOn = !this.isOn;
        return null;
      case 'color':
        this.color = after(COLORS, this.color);
        this.stop();
        return `${this.color.name}, ${digits(this.color.wavelength * 1e9)} nm.`;
      case 'target':
        this.choice = after(CHOICES, this.choice);
        this.size = 0;
        this.stop();
        return `${this.choice.name} ${this.choice.sizes[0]!.name}.`;
      case 'adjust':
        if (this.target.kind === 'interferometer') {
          this.isMoving = !this.isMoving;
          return this.isMoving ? 'El espejo se aleja, muy despacio.' : 'Espejo quieto.';
        }
        this.size = (this.size + 1) % this.choice.sizes.length;
        return `${this.choice.name} ${this.choice.sizes[this.size]!.name}.`;
      default:
        this.isSmoky = !this.isSmoky;
        return this.isSmoky ? 'Con humo se ve el haz.' : 'Sin humo, un láser no se ve de lado.';
    }
  }

  private stop(): void {
    this.isMoving = false;
    this.moved = 0;
  }
  reset(): void {
    this.stop();
  }

  watches(eye: Vec3): boolean {
    return watchesLasers(eye);
  }

  read(): RigReading {
    const { choice, color, target } = this;
    const mark = firstMark(target, color.wavelength, THROW);
    const half = mark === null ? 0.14 : Math.min(LASERS.wide / 2, mark * 3.3);
    // Del centro a un lado: el otro es igual.
    const places = Array.from({ length: 161 }, (_, i) => (i / 160) * half);
    // Los puntos de una red son tan finos que caerían entre dos de la gráfica.
    if (target.kind === 'grating')
      for (const angle of orders(target.apart, color.wavelength)) {
        const at = THROW * Math.tan(angle);
        if (at > -1e-6 && at < half) places.push(Math.max(0, at - 2 * BEAM), at, at + 2 * BEAM);
      }
    const points = places
      .sort((a, b) => a - b)
      .map((off) => [off * 100, brightness(target, color.wavelength, off, THROW) * 100] as const);
    return {
      title: `${choice.name} ${choice.sizes[this.size]!.name}`,
      rows: [
        ['Color', `${color.name.toLowerCase()}, ${digits(color.wavelength * 1e9)} nm`],
        ['Hasta la pantalla', `${digits(THROW, 1)} m`],
        ...(mark === null
          ? ([
              ['El espejo se ha movido', `${digits(this.moved * 1e9)} nm`],
              ['Anillos que han nacido', digits((2 * this.moved) / color.wavelength, 1)],
            ] as const)
          : [[choice.mark, `${digits(mark * 1000, mark < 0.1 ? 1 : 0)} mm`] as const]),
      ],
      chart: { label: 'Luz en la pantalla', x: 'cm del centro', y: '%', lines: [points] },
      note: choice.note,
    };
  }
}
