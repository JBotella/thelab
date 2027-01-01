import { add, lerp, multiply, quatAround, rotate, type Transform, type Vec3 } from '@/core/math';
import type { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { CENTRIFUGE, watchesCentrifuge } from '@/game/level/centrifuge';
import { Pilot, RELAXED, TRAINED, type Tolerance } from '@/systems/biology/gforce';
import { after, digits, type Rig, type RigReading } from './Rig';

const STANDARD = 9.81;
const { x: X, y: Y, z: Z, arm: ARM, drop: DROP, eyes: EYES } = CENTRIFUGE;
/** m del gozne al centro de lo que va dentro. */
const BODY = 0.9;
/** kg de la cabina vacía. */
const CABIN = 350;
/** rad/s² con los que arranca y frena. */
const PICKUP = 1.3;
/** g que se pueden pedir; para una persona, no más de 9. */
const LEVELS = [2, 3, 4.5, 6, 9, 20, 40, 60, 100] as const;
const SAFE = 9;
/** s a tope cuando va alguien de verdad. */
const RIDE = 14;

export interface Cargo {
  readonly name: string;
  readonly mass: number;
  readonly looks: 'person' | 'jelly' | 'melon' | 'egg';
  readonly person?: Tolerance;
  /** g a los que se rompe. */
  readonly limit?: number;
  readonly breaks?: string;
}
export const CARGOES: readonly Cargo[] = [
  { name: 'Persona sin entrenar', mass: 75, looks: 'person', person: RELAXED },
  { name: 'Piloto con traje anti-g', mass: 80, looks: 'person', person: TRAINED },
  // Aguanta su peso y poco más: a 1 g ya tiembla.
  { name: 'Flan', mass: 0.4, looks: 'jelly', limit: 3.5, breaks: 'El flan se ha desparramado' },
  // Lo que pide la prensa para romperla, 4 kN, entre lo que pesa.
  { name: 'Sandía', mass: 7, looks: 'melon', limit: 58, breaks: 'La sandía ha reventado' },
  // Un huevo de pie aguanta unos 50 N.
  { name: 'Huevo', mass: 0.06, looks: 'egg', limit: 85, breaks: 'El huevo se ha roto' },
];

/** Un brazo que gira con una cabina colgada en la punta: dentro, todo pesa más. */
export class Centrifuge implements Rig {
  cargo = CARGOES[0]!;
  /** Índice en LEVELS. */
  level = 1;
  isOn = false;
  /** rad/s, y radianes girados. */
  spin = 0;
  turn = 0;
  private before = { turn: 0, swing: 0 };
  /** Radianes que se aparta la cabina de la vertical. */
  swing = 0;
  pilot = new Pilot();
  isBroken = false;
  /** Lleva a quien juega. */
  isAboard = false;
  private timer = 0;
  private arrived = false;
  private fainted: { readonly g: number; readonly after: number } | null = null;
  private most = 1;
  /** s desde que se pidió girar. */
  private age = 0;

  constructor(private readonly physics: PhysicsWorld) {}

  private get gravity(): number {
    return Math.hypot(...this.physics.gravity);
  }
  /** m del eje a lo que va dentro. */
  get radius(): number {
    return ARM + BODY * Math.sin(this.swing);
  }
  /** m/s² hacia fuera. */
  private get pull(): number {
    return this.spin ** 2 * this.radius;
  }
  /** Veces que pesa lo de siempre. */
  get g(): number {
    return Math.hypot(this.gravity, this.pull) / STANDARD;
  }
  /** s que lleva a tope quien va dentro. */
  get held(): number {
    return this.timer;
  }
  get goal(): number {
    return LEVELS[this.level]!;
  }

  /** rad/s que hacen falta para esas g, con la cabina ya levantada. */
  private spinFor(g: number): number {
    const pull = Math.sqrt(Math.max(0, (g * STANDARD) ** 2 - this.gravity ** 2));
    const swing = Math.atan2(pull, this.gravity);
    return Math.sqrt(pull / (ARM + BODY * Math.sin(swing)));
  }

  step(dt: number): void {
    this.before = { turn: this.turn, swing: this.swing };
    const goal = this.isOn ? this.spinFor(this.goal) : 0;
    const by = PICKUP * (1 + this.spin * 0.12) * dt;
    this.spin += Math.min(by, Math.max(-by, goal - this.spin));
    if (this.spin === 0 && !this.isOn) this.swing *= Math.exp(-dt * 3);
    else {
      // La cabina se aparta hasta que lo que pesa le cae a los pies.
      const swing = Math.atan2(this.pull, this.gravity);
      this.swing += (swing - this.swing) * (1 - Math.exp(-dt * 4));
    }
    this.turn += this.spin * dt;
    if (this.isOn) this.age += dt;
    const { person, limit } = this.cargo;
    const { g } = this;
    if (this.isOn) this.most = Math.max(this.most, g);
    if (limit !== undefined && g >= limit) this.isBroken = true;
    if (person) {
      const was = this.pilot.isOut;
      this.pilot.step(dt, g, person);
      if (this.pilot.isOut && !was) {
        this.fainted = { g, after: this.age };
        // Se para sola: nadie se queda dando vueltas sin sentido.
        this.isOn = false;
      }
    }
    if (this.isAboard) this.attend(dt);
  }

  /** Con alguien dentro da una vuelta con principio y fin. */
  private attend(dt: number): void {
    if (this.isOn && this.spin >= this.spinFor(this.goal) * 0.99) this.timer += dt;
    if (this.timer > RIDE) this.isOn = false;
    if (!this.isOn && this.spin === 0) {
      this.isAboard = false;
      this.arrived = true;
    }
  }

  /** true una vez, al pararse con quien juega dentro. */
  takeArrival(): boolean {
    const { arrived } = this;
    this.arrived = false;
    return arrived;
  }

  /** La cabina, con el gozne en su origen: mira hacia donde va. */
  cabinAt(alpha: number): Transform {
    const turn = quatAround([0, 1, 0], lerp(this.before.turn, this.turn, alpha));
    const swing = quatAround([0, 0, 1], lerp(this.before.swing, this.swing, alpha));
    return {
      position: add([X, Y, Z], rotate(turn, [ARM, 0, 0])),
      rotation: multiply(turn, swing),
    };
  }
  armAt(alpha: number): number {
    return lerp(this.before.turn, this.turn, alpha);
  }
  /** Los ojos de quien va dentro. */
  seatAt(alpha: number): Transform {
    const { position, rotation } = this.cabinAt(alpha);
    const sitting: Vec3 = [0, -EYES, 0];
    return { position: add(position, rotate(rotation, sitting)), rotation };
  }

  get hums() {
    if (this.spin < 0.05) return [];
    const fast = Math.min(1, this.spin / 16);
    return [{ at: [X, 1, Z] as Vec3, level: 0.25 + 0.6 * fast, pitch: 55 + 150 * fast }];
  }

  private start(): void {
    this.isOn = true;
    this.age = this.timer = 0;
    this.most = 1;
    this.fainted = null;
    this.isBroken = false;
  }

  act(command: string): string | null {
    switch (command) {
      case 'start':
        if (this.isOn) {
          this.isOn = false;
          return 'Frenando.';
        }
        this.start();
        return null;
      case 'more':
      case 'less': {
        const most = this.cargo.person ? LEVELS.indexOf(SAFE) : LEVELS.length - 1;
        const next = this.level + (command === 'more' ? 1 : -1);
        if (next > most && this.cargo.person) return 'Con una persona dentro, no más de 9 g.';
        this.level = Math.min(most, Math.max(0, next));
        return `Llegará a ${digits(this.goal, this.goal % 1 ? 1 : 0)} g.`;
      }
      case 'load':
        if (this.spin > 0) return 'Espera a que se pare.';
        this.cargo = after(CARGOES, this.cargo);
        if (this.cargo.person) this.level = Math.min(this.level, LEVELS.indexOf(SAFE));
        this.reset();
        return `En la cabina: ${this.cargo.name.toLowerCase()}.`;
      default:
        if (this.spin > 0) return 'Espera a que se pare.';
        if (!this.cargo.person) this.cargo = CARGOES[0]!;
        this.level = Math.min(this.level, LEVELS.indexOf(SAFE));
        this.reset();
        this.isAboard = true;
        this.start();
        return `Agárrate: ${digits(this.goal, this.goal % 1 ? 1 : 0)} g durante ${RIDE} segundos.`;
    }
  }

  reset(): void {
    if (this.isAboard) {
      this.isAboard = false;
      this.arrived = true;
    }
    this.isOn = this.isBroken = false;
    this.spin = this.swing = this.age = this.timer = 0;
    this.most = 1;
    this.pilot = new Pilot();
    this.fainted = null;
  }

  watches(eye: Vec3): boolean {
    return this.isAboard || watchesCentrifuge(eye);
  }

  /** Lo que le ha pasado a lo que va dentro. */
  private get verdict(): string | undefined {
    const { cargo, fainted } = this;
    if (this.isBroken) return `${cargo.breaks} a ${digits(cargo.limit!, 1)} g.`;
    if (fainted)
      return `Se ha desmayado a los ${digits(fainted.after)} s, con ${digits(fainted.g, 1)} g.`;
    if (!cargo.person || !this.isOn) return undefined;
    const { grey, tunnel } = this.pilot.sight;
    if (tunnel > 0.2) return 'Ve como por un tubo.';
    return grey > 0.15 ? 'Lo ve todo gris.' : undefined;
  }

  read(): RigReading {
    const { cargo, g } = this;
    const weight = (times: number) => {
      const kilos = cargo.mass * times;
      return kilos >= 1 ? `${digits(kilos, kilos < 10 ? 1 : 0)} kg` : `${digits(kilos * 1000)} g`;
    };
    const { verdict } = this;
    return {
      title: cargo.name,
      rows: [
        ['Ahora', `${digits(g, 1)} g (pide ${digits(this.goal, this.goal % 1 ? 1 : 0)})`],
        ['Vueltas por minuto', digits((this.spin * 30) / Math.PI)],
        ['Pesa como si fueran', weight(g)],
        ['Tira del brazo', `${digits(((cargo.mass + CABIN) * this.pull) / STANDARD / 1000, 1)} t`],
        ...(cargo.person
          ? [['Sangre en la cabeza', `${digits(this.pilot.blood * 100)} %`] as const]
          : []),
        ...(this.most > 1.05 ? [['Lo máximo', `${digits(this.most, 1)} g`] as const] : []),
      ],
      ...(verdict && { verdict }),
      note: cargo.person
        ? 'La sangre también pesa más, y el corazón no la sube hasta la cabeza.'
        : 'Las g crecen con el cuadrado de las vueltas: con el doble, el cuádruple.',
    };
  }

  /** Lo que se le apaga la vista a quien juega, si va dentro. */
  get veil(): { readonly grey: number; readonly tunnel: number } | null {
    return this.isAboard ? this.pilot.sight : null;
  }
}

/** Altura del suelo de la cabina, desde el gozne. */
export const CABIN_FLOOR = -DROP;
