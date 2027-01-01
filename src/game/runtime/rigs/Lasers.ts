import type { Vec3 } from '@/core/math';
import { LASERS, THROW, watchesLasers } from '@/game/level/lasers';
import { BEAM, brightness, firstMark, orders, type Target } from '@/systems/optics/diffraction';
import {
  action,
  after,
  choice,
  digits,
  range,
  toggle,
  unit,
  type Rig,
  type RigReading,
  type RigSetting,
} from './Rig';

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
/** El nombre de un color, por sus nm. */
const BANDS = [
  [450, 'Violeta'],
  [495, 'Azul'],
  [565, 'Verde'],
  [590, 'Amarillo'],
  [620, 'Naranja'],
  [Infinity, 'Rojo'],
] as const;
const colorAt = (wavelength: number) => ({
  wavelength,
  name: BANDS.find(([most]) => wavelength * 1e9 < most)![1],
});
/** Cómo se llama algo con medidas a gusto de quien juega. */
const sizeName = (target: Target): string => {
  if (target.kind === 'pair') return `a ${microns(target.apart)}`;
  if (target.kind === 'grating') return `de ${digits(1e-3 / target.apart)} por mm`;
  return target.kind === 'interferometer' ? 'de Michelson' : `de ${microns(target.width)}`;
};
/** m/s a los que se mueve el espejo. */
const CREEP = 0.25e-6;

/** Un láser, lo que se le pone delante y el dibujo que deja en la pantalla. */
export class Lasers implements Rig {
  isOn = true;
  isSmoky = true;
  color: { readonly name: string; readonly wavelength: number } = COLORS[0];
  private choice = CHOICES[0]!;
  private chosen: Target = CHOICES[0]!.sizes[0]!.target;
  /** m que se ha movido el espejo. */
  moved = 0;
  isMoving = false;

  get target(): Target {
    const target = this.chosen;
    return target.kind === 'interferometer'
      ? { ...target, path: target.path + this.moved }
      : target;
  }

  private get size(): string {
    const known = this.choice.sizes.find(({ target }) => target === this.chosen);
    return known?.name ?? sizeName(this.chosen);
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
        this.color = after<Lasers['color']>(COLORS, this.color);
        this.stop();
        return `${this.color.name}, ${digits(this.color.wavelength * 1e9)} nm.`;
      case 'target':
        this.put(after(CHOICES, this.choice));
        return `${this.choice.name} ${this.size}.`;
      case 'adjust':
        if (this.target.kind === 'interferometer') {
          this.isMoving = !this.isMoving;
          return this.isMoving ? 'El espejo se aleja, muy despacio.' : 'Espejo quieto.';
        }
        this.chosen = after(
          this.choice.sizes.map(({ target }) => target),
          this.chosen,
        );
        return `${this.choice.name} ${this.size}.`;
      default:
        this.isSmoky = !this.isSmoky;
        return this.isSmoky ? 'Con humo se ve el haz.' : 'Sin humo, un láser no se ve de lado.';
    }
  }

  private stop(): void {
    this.isMoving = false;
    this.moved = 0;
  }
  private put(choice: Choice): void {
    this.choice = choice;
    this.chosen = choice.sizes[0]!.target;
    this.stop();
  }

  settings(): readonly RigSetting[] {
    const { chosen } = this;
    const mm = (value: number) => `${digits(value * 1000, 3)} mm`;
    const sizes: RigSetting[] = [];
    if (chosen.kind === 'pair') {
      const { width, apart } = chosen;
      sizes.push(
        range('Entre las dos rendijas', apart, [3e-5, 5e-4, 5e-6], mm, (next) => {
          this.chosen = { ...chosen, apart: next, width: Math.min(width, next / 1.5) };
        }),
        range('Ancho de cada una', width, [5e-6, apart / 1.5, 1e-6], mm, (next) => {
          this.chosen = { ...chosen, width: next };
        }),
      );
    } else if (chosen.kind === 'grating')
      sizes.push(
        range('Rayas', 1e-3 / chosen.apart, [50, 1200, 10], unit('por mm'), (lines) => {
          this.chosen = { ...chosen, apart: 1e-3 / lines };
        }),
      );
    else if (chosen.kind === 'interferometer')
      sizes.push(action(this.isMoving ? 'Parar el espejo' : 'Mover el espejo', 'adjust'));
    else
      sizes.push(
        range('Ancho', chosen.width, [1e-5, 5e-4, 5e-6], mm, (width) => {
          this.chosen = { ...chosen, width };
        }),
      );
    return [
      action(this.isOn ? 'Apagar' : 'Encender', 'start'),
      range(
        'Color',
        this.color.wavelength,
        [380e-9, 750e-9, 1e-9],
        (length) => `${colorAt(length).name}, ${digits(length * 1e9)} nm`,
        (wavelength) => {
          this.color = colorAt(wavelength);
          this.stop();
        },
      ),
      choice('Qué se le pone delante', CHOICES, this.choice.name, (one) => this.put(one)),
      ...sizes,
      toggle('Humo', this.isSmoky, (on) => (this.isSmoky = on)),
    ];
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
      title: `${choice.name} ${this.size}`,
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
