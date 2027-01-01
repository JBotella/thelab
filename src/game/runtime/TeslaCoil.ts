import { add, distance, scale, type Vec3 } from '@/core/math';
import { CAGE, COIL, isInCage, ROD, rodTip } from '@/game/level/tesla';
import {
  fieldAt,
  noteAt,
  sparkLength,
  strikeGoal,
  topVoltage,
  type Goal,
} from '@/systems/electricity/tesla';

/** Un rayo, mientras se ve. */
export interface Arc {
  readonly key: number;
  readonly from: Vec3;
  readonly to: Vec3;
  /** En qué ha dado; null si se ha perdido en el aire. */
  readonly hit: string | null;
  age: number;
}

export interface TeslaScene {
  /** Ojos de quien juega. */
  readonly eye: Vec3;
  /** Lo metálico que hay cerca. */
  metals(): readonly Goal[];
}

export const TESLA_POWER = { least: 2, most: 10, step: 2 } as const;
/** El que le da a quien juega. */
export const PLAYER_HIT = '@player';
const CENTER: Vec3 = [COIL.x, COIL.y, COIL.z];
/** s que dura a la vista cada rayo, y entre uno y otro. */
const LASTS = 0.09;
const EVERY = 0.045;
/** Chispas por segundo sin música: dos por cada vuelta de la red de 50 Hz. */
export const MAINS = 100;
/** m de lo metálico que cuenta. */
const LOOKS = 7;

const CAGE_TOPS: readonly Goal[] = [-1, 0, 1].flatMap((side) =>
  [-1, 0, 1].map((way) => ({
    id: 'cage',
    at: [CAGE.x + side * CAGE.half, CAGE.height, CAGE.z + way * CAGE.half] as Vec3,
  })),
);

/** La bobina: cuándo salta cada chispa, y adónde. */
export class TeslaCoil {
  isOn = false;
  hasMusic = false;
  /** kW */
  power = 6;
  /** Índice en ROD.gaps. */
  rod = 1;
  arcs: readonly Arc[] = [];
  /** Hz a los que salta ahora: es la nota que se oye. 0, callada. */
  pitch = 0;
  /** Veces que le ha dado a quien juega. */
  shocks = 0;
  private time = 0;
  private wait = 0;
  private count = 0;

  get reach(): number {
    return sparkLength(this.power * 1000);
  }
  get volts(): number {
    return this.isOn ? topVoltage(this.power * 1000, COIL.radius) : 0;
  }
  /** V/m en un punto: dentro de la jaula, nada. */
  fieldIn(point: Vec3): number {
    return isInCage(point) ? 0 : fieldAt(this.volts, COIL.radius, distance(point, CENTER));
  }

  toggle(): void {
    this.isOn = !this.isOn;
    this.time = 0;
    if (!this.isOn) this.arcs = [];
  }

  step(dt: number, scene: TeslaScene): void {
    for (const arc of this.arcs) arc.age += dt;
    if (this.arcs.some(({ age }) => age > LASTS))
      this.arcs = this.arcs.filter(({ age }) => age <= LASTS);
    if (!this.isOn) {
      this.pitch = 0;
      return;
    }
    this.time += dt;
    this.pitch = this.hasMusic ? (noteAt(this.time) ?? 0) : MAINS;
    this.wait -= dt;
    if (this.wait > 0 || this.pitch === 0) return;
    this.wait = EVERY * (0.6 + 0.8 * Math.random());
    this.strike(scene);
  }

  private strike(scene: TeslaScene): void {
    const { eye } = scene;
    const goals: Goal[] = [
      { id: 'rod', at: rodTip(ROD.gaps[this.rod]!) },
      ...CAGE_TOPS,
      ...(isInCage(eye) ? [] : [{ id: PLAYER_HIT, at: add(eye, [0, 0.14, 0]) }]),
      ...scene.metals().filter(({ at }) => distance(at, CENTER) < LOOKS && !isInCage(at)),
    ];
    const goal = strikeGoal(CENTER, COIL.radius, this.reach, goals, Math.random());
    const angle = Math.random() * Math.PI * 2;
    // Sin nada a su alcance, se abre en el aire y se apaga.
    const loose = scale(
      [Math.cos(angle), Math.random() * 0.7 - 0.25, Math.sin(angle)],
      COIL.radius + this.reach * (0.45 + 0.4 * Math.random()),
    );
    const to = goal?.at ?? add(CENTER, loose);
    const way = [to[0] - COIL.x, 0, to[2] - COIL.z] as const;
    const flat = Math.hypot(way[0], way[2]) || 1;
    const from = add(CENTER, scale(way, COIL.radius / flat));
    if (goal?.id === PLAYER_HIT) this.shocks++;
    this.arcs = [...this.arcs, { key: this.count++, from, to, hit: goal?.id ?? null, age: 0 }];
  }
}
