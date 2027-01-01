import type { Vec3 } from '@/core/math';
import { OBSERVATORY } from '@/game/level/dimensions';
import { isOnPlaza, watchesPlaza } from '@/game/level/exhibits';
import { PLAYER } from '@/game/player/Player';
import { choice, digits, range, unit, type Rig, type RigReading, type RigSetting } from './Rig';

const EARTH = 9.81;
/** m que se puede saltar antes de dar en el techo. */
const ROOM = OBSERVATORY.height - PLAYER.height;
/** m/s² en la superficie. */
interface World {
  readonly name: string;
  readonly pull: number;
}
export const WORLDS: readonly World[] = [
  { name: 'La Tierra', pull: 9.81 },
  { name: 'La Luna', pull: 1.62 },
  { name: 'Marte', pull: 3.72 },
  { name: 'Mercurio', pull: 3.7 },
  { name: 'Venus', pull: 8.87 },
  { name: 'Ceres, un planeta enano', pull: 0.28 },
  { name: 'Saturno, en sus nubes', pull: 10.44 },
  { name: 'Júpiter, en sus nubes', pull: 24.79 },
  { name: 'El Sol', pull: 274 },
];

/** Un círculo en el que pesas lo que pesarías en otro mundo. */
export class Plaza implements Rig {
  world = WORLDS[1]!;
  /** kg de quien juega, y a quién se le dice cuando los cambia. */
  mass: number = PLAYER.mass;
  onMass: ((kg: number) => void) | null = null;
  /** m sobre el suelo, ahora y lo más alto del último salto. */
  private height = 0;
  private peak = 0;
  /** m del último salto. */
  jump = 0;

  /** Veces que pesa lo de siempre quien está ahí, también en el aire. */
  shareAt(position: Vec3): number {
    const isHere = isOnPlaza(position);
    this.height = isHere ? Math.max(0, position[1]) : 0;
    if (this.height > 0.05) this.peak = Math.max(this.peak, this.height);
    else if (this.peak > 0) {
      this.jump = this.peak;
      this.peak = 0;
    }
    return isHere ? this.world.pull / EARTH : 1;
  }

  step(): void {
    // No tiene nada que mover: pesa quien se pone encima.
  }

  act(command: string): string | null {
    const by = command === 'next' ? 1 : command === 'back' ? -1 : 0;
    const next = WORLDS.indexOf(this.world) + by + WORLDS.length;
    this.go(WORLDS[by === 0 ? 0 : next % WORLDS.length]!);
    return `${this.world.name}.`;
  }
  private go(world: World): void {
    this.world = world;
    this.jump = this.peak = 0;
  }

  settings(): readonly RigSetting[] {
    return [
      range(
        'Tu masa',
        this.mass,
        [10, 250, 0.5],
        unit('kg', 1),
        (kg) => {
          this.mass = kg;
          this.onMass?.(kg);
        },
        'La que marca tu báscula de casa. Se recuerda en este equipo. El salto no cambia con ella: se cuenta el tuyo de siempre.',
      ),
      choice('Mundo', WORLDS, this.world.name, (world) => this.go(world)),
      range('Gravedad a tu gusto', this.world.pull, [0.1, 40, 0.1], unit('m/s²', 1), (pull) =>
        this.go({ name: 'Un mundo a tu medida', pull }),
      ),
    ];
  }

  reset(): void {
    this.jump = this.peak = 0;
  }
  watches(eye: Vec3): boolean {
    return watchesPlaza(eye);
  }

  read(): RigReading {
    const { world, mass } = this;
    const share = world.pull / EARTH;
    const high = PLAYER.jumpHeight / share;
    return {
      title: world.name,
      rows: [
        ['Gravedad', `${digits(world.pull, 2)} m/s²`],
        ['Tu masa', `${digits(mass, mass % 1 ? 1 : 0)} kg, aquí y en todas partes`],
        ['Una báscula marcaría', `${digits(mass * share, mass * share < 100 ? 1 : 0)} kg`],
        ['Puedes saltar', high < 1 ? `${digits(high * 100)} cm` : `${digits(high, 1)} m`],
        ...(this.jump > 0 ? [['Tu último salto', `${digits(this.jump, 2)} m`] as const] : []),
      ],
      ...(high > ROOM && {
        verdict: 'Con tu salto de siempre, aquí das con la cabeza en el techo.',
      }),
      ...(world.pull > 200 && {
        verdict: 'Aquí ni te levantarías del suelo: pesas 28 veces más.',
      }),
      note: 'Tienes la misma fuerza en las piernas en todas partes: lo que cambia es cuánto tira el suelo de ti. Solo cambias tú, y solo dentro del círculo. Pon tu masa en AJUSTES.',
    };
  }
}
