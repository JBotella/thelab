import { clamp, lerp, type Vec3 } from '@/core/math';
import type { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { FLUME, flumeBed, watchesFlume } from '@/game/level/flume';
import { ShallowChannel } from '@/systems/fluids/shallow';
import { after, digits, type Rig, type RigReading } from './Rig';

const CELL = 0.05;
const CELLS = Math.round(FLUME.long / CELL);
const WATER = 1000;

const MODES = {
  dam: { name: 'Presa que se rompe', sizes: [0.5, 0.7, 0.9] },
  waves: { name: 'Oleaje', sizes: [0.04, 0.08, 0.12] },
  tsunami: { name: 'Ola gigante', sizes: [0.1, 0.18, 0.26] },
} as const;
type Mode = keyof typeof MODES;
const ORDER = Object.keys(MODES) as Mode[];
/** m de agua con los que empieza el canal: una película en la presa, y casi hasta el llano en las olas. */
const STILL = { dam: 0.03, waves: 0.38, tsunami: 0.38 } as const;
/** s de una ola a la siguiente, y s que dura el empujón de la gigante. */
const PERIOD = 2.4;
const SHOVE = 1.1;

export interface Thing {
  readonly name: string;
  /** kg, y m a lo largo, de alto y de ancho. */
  readonly mass: number;
  readonly size: Vec3;
  /** m desde la pala. */
  readonly at: number;
  readonly looks: 'house' | 'boat';
  readonly color: string;
}
export const THINGS: readonly (Thing | null)[] = [
  {
    ...{ name: 'Casa de madera', mass: 14, looks: 'house', color: '#c99a66' },
    ...{ size: [0.45, 0.4, 0.5], at: 12.8 },
  },
  {
    ...{ name: 'Casa de ladrillo', mass: 62, looks: 'house', color: '#b4553a' },
    ...{ size: [0.45, 0.4, 0.5], at: 12.8 },
  },
  {
    ...{ name: 'Barco', mass: 32, looks: 'boat', color: '#2b6f9e' },
    ...{ size: [0.9, 0.22, 0.34], at: 6.2 },
  },
  null,
];
/** Lo que frena un bloque en una corriente, y lo que agarra en el suelo mojado. */
const DRAG = 1.6;
const GRIP = 0.55;
/** m que ha de moverse una casa para darla por arrancada. */
const TORN = 0.12;
/** Sondas que miden el frente: m desde la pala. */
const PROBES = [5, 7.8] as const;
/** s que se mira, como mucho, lo que no se calma. */
const LASTS = 45;

/** Un canal con agua de verdad: presas, oleaje, maremotos, y algo que se los lleva. */
export class Flume implements Rig {
  mode: Mode = 'dam';
  size = 1;
  thing: Thing | null = THINGS[0]!;
  hasWall = false;
  water = this.fresh();
  isRunning = false;
  /** s desde que se soltó. */
  age = 0;
  /** Lo subida que está la compuerta, de 0 a 1, y m que ha avanzado la pala. */
  lift = 0;
  paddle = 0;
  /** Lo que hay en el agua: m desde la pala, altura de su base, m/s y radianes que cabecea. */
  spot = { at: 0, y: 0, speed: 0, tilt: 0 };
  private before = this.spot;
  private arrivals: (number | null)[] = [null, null];
  private deepest = 0;
  private fiercest = 0;
  private samples: { sea: [number, number][]; land: [number, number][] } = { sea: [], land: [] };
  /** Sube al cambiar algo que se dibuja. */
  changes = 0;

  constructor(private readonly physics: PhysicsWorld) {
    this.prepare();
  }

  private get gravity(): number {
    return Math.hypot(...this.physics.gravity);
  }
  /** m de agua, o de ola, que se han elegido. */
  get height(): number {
    return MODES[this.mode].sizes[this.size]!;
  }
  private fresh(): ShallowChannel {
    const bed = Float64Array.from({ length: CELLS }, (_, i) =>
      flumeBed((i + 0.5) * CELL, this.hasWall),
    );
    return new ShallowChannel(CELL, bed);
  }

  private prepare(): void {
    this.water = this.fresh();
    this.water.fill(STILL[this.mode]);
    if (this.mode === 'dam') this.water.fill(this.height, 0, FLUME.gate / CELL);
    this.isRunning = false;
    this.age = this.lift = this.paddle = this.deepest = this.fiercest = 0;
    this.arrivals = [null, null];
    this.samples = { sea: [], land: [] };
    const at = this.thing?.at ?? 0;
    this.spot = { at, y: 0, speed: 0, tilt: 0 };
    this.spot.y = this.rest(at).y;
    this.before = this.spot;
    this.changes++;
  }

  /** Agua a esa distancia: su fondo, su calado y su velocidad. */
  private sample(at: number) {
    const i = Math.round(clamp(at / CELL - 0.5, 0, CELLS - 1));
    return { bed: this.water.bed[i]!, depth: this.water.depth[i]!, speed: this.water.speedAt(i) };
  }
  /** Altura de la base de lo que hay puesto: en el fondo, o flotando. */
  private rest(at: number): { readonly y: number; readonly afloat: boolean } {
    const { bed, depth } = this.sample(at);
    if (!this.thing) return { y: bed, afloat: false };
    const { mass, size } = this.thing;
    const draft = mass / (WATER * size[0] * size[2]);
    const afloat = draft < size[1] && depth > draft;
    return { y: bed + (afloat ? depth - draft : 0), afloat };
  }

  /** Lo que se dibuja, entre los dos últimos pasos. */
  spotAt(alpha: number) {
    const { before, spot } = this;
    return {
      at: lerp(before.at, spot.at, alpha),
      y: lerp(before.y, spot.y, alpha),
      tilt: lerp(before.tilt, spot.tilt, alpha),
    };
  }

  step(dt: number): void {
    if (!this.isRunning) return;
    const { water, gravity, mode, height } = this;
    this.age += dt;
    let push = 0;
    if (mode === 'dam') this.lift = Math.min(1, this.lift + dt / 0.15);
    else {
      // Para levantar una ola, la pala ha de ir a la velocidad del agua de debajo: a·√(g/h).
      const most = height * Math.sqrt(gravity / STILL[mode]);
      if (mode === 'waves') push = most * Math.sin((2 * Math.PI * this.age) / PERIOD);
      else push = most / Math.cosh((3 * (this.age - SHOVE)) / SHOVE) ** 2;
      this.paddle += push * dt;
    }
    const isShut = mode === 'dam' && this.lift < 0.3;
    water.step(dt, gravity, push, isShut ? FLUME.gate / CELL : null);
    this.measure();
    this.carry(dt);
    const isCalm = mode !== 'waves' && this.age > 6 && water.fastest < 0.06;
    if (isCalm || this.age > LASTS) this.isRunning = false;
  }

  private measure(): void {
    const still = STILL[this.mode];
    PROBES.forEach((at, i) => {
      if (this.arrivals[i] === null && this.sample(at).depth > still + 0.02)
        this.arrivals[i] = this.age;
    });
    const land = this.sample(this.thing?.looks === 'house' ? this.thing.at : 12.8).depth;
    this.deepest = Math.max(this.deepest, land);
    const last = this.samples.sea.at(-1);
    if (!last || this.age - last[0] > 0.06) {
      this.samples.sea.push([this.age, this.sample(PROBES[1]).depth * 100]);
      this.samples.land.push([this.age, land * 100]);
    }
  }

  /** La corriente empuja lo que hay en el agua, que flota o se agarra al fondo con lo que le queda de peso. */
  private carry(dt: number): void {
    const { thing, gravity } = this;
    this.before = this.spot;
    if (!thing) return;
    const [long, high, wide] = thing.size;
    let { at, speed } = this.spot;
    // El agua que le llega, no la que tiene debajo.
    const face = this.sample(at - long / 2 - 0.05);
    const { afloat } = this.rest(at);
    const wet = clamp(this.sample(at).depth, 0, high);
    const draft = Math.min(wet, thing.mass / (WATER * long * wide));
    const rush = face.speed - speed;
    const area = wide * (afloat ? draft : Math.min(face.depth, high));
    const drag = (WATER * DRAG * area * rush * Math.abs(rush)) / 2;
    this.fiercest = Math.max(this.fiercest, Math.abs(drag));
    const pressed = Math.max(0, thing.mass - WATER * long * wide * wet) * gravity;
    const hold = afloat ? 0 : pressed * GRIP;
    const level = (x: number) => {
      const { bed, depth } = this.sample(x);
      return depth > 0.01 ? bed + depth : null;
    };
    const [back, front] = [level(at - long / 2), level(at + long / 2)];
    const slope = back !== null && front !== null ? (front - back) / long : 0;
    // Lo que flota baja también por la cuesta del agua, y arrastra parte de ella.
    const force = drag - (afloat ? thing.mass * gravity * slope : 0);
    const inertia = thing.mass + 0.3 * WATER * long * wide * wet;
    if (Math.abs(speed) < 0.01 && Math.abs(force) <= hold) speed = 0;
    else {
      const grip = Math.sign(speed || force) * hold;
      const faster = speed + ((force - grip) / inertia) * dt;
      speed = speed !== 0 && Math.sign(faster) !== Math.sign(speed) && hold > 0 ? 0 : faster;
    }
    const [first, last] = [1 + long / 2, FLUME.long - long / 2 - 0.05];
    const next = clamp(at + speed * dt, first, last);
    if (next === first || next === last) speed = 0;
    at = next;
    const { y } = this.rest(at);
    const fall = 1 - Math.exp(-dt * 14);
    this.spot = {
      at,
      speed,
      y: lerp(this.spot.y, y, fall),
      tilt: lerp(this.spot.tilt, afloat ? Math.atan(slope) : 0, fall),
    };
  }

  act(command: string): string | null {
    switch (command) {
      case 'start': {
        if (this.isRunning) {
          this.prepare();
          return 'El canal vuelve a estar en calma.';
        }
        this.prepare();
        this.isRunning = true;
        return null;
      }
      case 'mode':
        this.mode = after(ORDER, this.mode);
        this.prepare();
        return `${MODES[this.mode].name}.`;
      case 'size':
        this.size = (this.size + 1) % 3;
        this.prepare();
        return `${digits(this.height * 100)} cm.`;
      case 'thing':
        this.thing = after(THINGS, this.thing);
        this.prepare();
        return this.thing ? `En el agua: ${this.thing.name.toLowerCase()}.` : 'Solo agua.';
      default:
        this.hasWall = !this.hasWall;
        this.prepare();
        return this.hasWall ? 'Dique puesto delante del llano.' : 'Sin dique.';
    }
  }

  reset(): void {
    this.prepare();
  }

  watches(eye: Vec3): boolean {
    return watchesFlume(eye);
  }

  /** Lo que le ha pasado a lo que había. */
  get verdict(): string | null {
    const { thing } = this;
    if (!thing || this.age < 1) return null;
    const moved = this.spot.at - thing.at;
    if (thing.looks === 'boat')
      return Math.abs(moved) > 1 ? `El barco ha acabado a ${digits(Math.abs(moved), 1)} m.` : null;
    if (this.deepest < 0.005) return 'A la casa no le ha llegado el agua.';
    return Math.abs(moved) > TORN
      ? 'El agua se ha llevado la casa.'
      : 'La casa aguanta en su sitio.';
  }

  read(): RigReading {
    const { mode, height, gravity } = this;
    const [near, far] = this.arrivals;
    const speed = near !== null && far !== null ? (PROBES[1] - PROBES[0]) / (far! - near!) : null;
    const ideal = mode === 'dam' ? null : Math.sqrt(gravity * STILL[mode]);
    const verdict = this.verdict;
    return {
      title: `${MODES[mode].name}: ${digits(height * 100)} cm`,
      rows: [
        ['En el agua', `${this.thing?.name ?? 'nada'}${this.hasWall ? ', con dique' : ''}`],
        ...(speed !== null && Number.isFinite(speed)
          ? [['Velocidad del frente', `${digits(speed, 2)} m/s`] as const]
          : []),
        ...(ideal !== null
          ? [['Una ola baja iría a √(g·h)', `${digits(ideal, 2)} m/s`] as const]
          : []),
        ...(this.age > 0
          ? ([
              ['Agua en el llano', `${digits(this.deepest * 100, 1)} cm`],
              ...(this.thing
                ? ([['Empujón más fuerte', `${digits(this.fiercest)} N`]] as const)
                : []),
            ] as const)
          : []),
      ],
      chart: {
        label: 'Agua en el canal, en azul, y en el llano, en naranja',
        x: 's',
        y: 'cm',
        lines: [this.samples.sea, this.samples.land],
      },
      ...(verdict && { verdict }),
      note: 'Azul, el canal; naranja, el llano. Una ola larga corre más cuanto más hondo es el mar: en alta mar, como un avión.',
    };
  }
}
