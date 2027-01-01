import { add, rotate, scale, toLocal, type Transform, type Vec3 } from '@/core/math';
import { LININGS, PLATES, plateLike, type Ammo, type Plate } from '@/entities/ballistics/data';
import { ALLOWED, Slab, standardFire } from '@/systems/ballistics/furnace';
import {
  afterAir,
  energyOf,
  overpressure,
  strike,
  swingHeight,
  type Impact,
} from '@/systems/ballistics/impact';
import { toWorld } from '@/systems/electricity/terminals';
import { paceOf, shownPace } from './chemistry';
import {
  Apparatus,
  type ApparatusReading,
  type DummyReading,
  type ModelOf,
  type Obstacle,
  type Surroundings,
} from './types';

/** m que alcanza un disparo, y s que tarda en verse: a cámara lenta. */
const RANGE = 40;
export const SLOW_MOTION = 0.7;
/** Agujeros que se recuerdan en cada placa. */
const HOLES = 14;
const MARKS = 40;
const AHEAD: Vec3 = [1, 0, 0];

/** Algo en lo que da una bala: a cuántos metros de la boca, y qué es. */
export interface Hit {
  readonly metres: number;
  readonly on: Plate['kind'] | 'wall' | { readonly piece: string };
}

/** Una bala en vuelo: por dónde pasa y a cuántos m/s llega a cada punto. */
export interface Flight {
  readonly hits: readonly Hit[];
  readonly points: readonly { readonly at: Vec3; readonly speed: number }[];
  /** s desde el disparo. */
  age: number;
}

/** Por dónde corta una recta la caja centrada de medio lado `half`; null si no la toca. */
function slab(from: Vec3, along: Vec3, half: Vec3): readonly [number, number] | null {
  let [enter, leave] = [-Infinity, Infinity];
  for (const axis of [0, 1, 2] as const) {
    if (Math.abs(along[axis]) < 1e-9) {
      if (Math.abs(from[axis]) > half[axis]) return null;
      continue;
    }
    const [a, b] = [-1, 1].map((side) => (side * half[axis] - from[axis]) / along[axis]);
    enter = Math.max(enter, Math.min(a!, b!));
    leave = Math.min(leave, Math.max(a!, b!));
  }
  return enter < leave && leave > 0 ? [enter, leave] : null;
}

const alongOf = (pose: Transform, vector: Vec3): Vec3 => {
  const [x, y, z, w] = pose.rotation;
  return rotate([-x, -y, -z, w], vector);
};

/** Un agujero en una pieza: dónde y hacia dónde mira, respecto a ella. Sin pieza, en una pared. */
export interface Mark {
  readonly id: string | null;
  readonly at: Vec3;
  readonly way: Vec3;
  readonly size: number;
}

/** Lo que una bala encuentra en su camino. */
interface InLine {
  readonly near: number;
  readonly apparatus: Target | Chronograph | Pendulum;
  readonly at: Vec3;
  /** Hacia dónde va, a lo largo del X de la pieza. */
  readonly way: 1 | -1;
}

/** Cañón de laboratorio: fijo, dispara siempre igual. */
export class Gun extends Apparatus<ModelOf<'gun'>> {
  shots = 0;
  flight: Flight | null = null;
  private wasPressed = false;
  /** Lo que ha hecho el último disparo, cuando ya se ha visto. */
  result: string | null = null;
  /** Agujeros en piezas del jugador. */
  marks: readonly Mark[] = [];
  private queue: { left: number; run: () => void }[] = [];

  get ammo(): Ammo {
    return this.model.round;
  }

  step(dt: number, world: Surroundings, others: readonly Apparatus[]): void {
    if (this.flight) this.flight.age += dt;
    for (const one of this.queue) one.left -= dt;
    const due = this.queue.filter(({ left }) => left <= 0);
    this.queue = this.queue.filter(({ left }) => left > 0);
    for (const { run } of due) run();
    const isPressed = world.controlOf(this.entity) > 0.5;
    if (isPressed && !this.wasPressed) this.fire(world, others);
    this.wasPressed = isPressed;
  }

  private fire(world: Surroundings, others: readonly Apparatus[]): void {
    const { ammo } = this;
    const pose = world.poseOf(this.entity);
    const muzzle = toWorld(pose, this.model.muzzle);
    const along = rotate(pose.rotation, AHEAD);
    const point = (metres: number): Vec3 =>
      muzzle.map((n, i) => n + along[i]! * metres) as unknown as Vec3;
    const inLine: InLine[] = [];
    for (const apparatus of others) {
      if (!(
        apparatus instanceof Target ||
        apparatus instanceof Chronograph ||
        apparatus instanceof Pendulum
      ))
        continue;
      const where = world.poseOf(apparatus.entity);
      const from = toLocal(where, muzzle).map(
        (n, i) => n - apparatus.window.at[i]!,
      ) as unknown as Vec3;
      const local = alongOf(where, along);
      const crossed = slab(from, local, apparatus.window.half);
      if (!crossed || crossed[0] < 0) continue;
      const at = from.map((n, i) => n + local[i]! * crossed[0]) as unknown as Vec3;
      inLine.push({ near: crossed[0], apparatus, at, way: local[0] < 0 ? -1 : 1 });
    }
    // Y lo que haya puesto el jugador, sea lo que sea; al final, la pared.
    const gels = world.gelAlong(muzzle, along, RANGE);
    const dummies = world.entities.filter(({ type }) => type === 'ballistics.dummy');
    const known = [
      this.entity.id,
      ...inLine.map(({ apparatus: { entity } }) => entity.id),
      ...dummies.map(({ id }) => id),
    ];
    const obstacles = world.crossed(muzzle, point(RANGE), known);
    const all = [...inLine, ...gels, ...obstacles].sort((a, b) => a.near - b.near);

    let speed = ammo.speed * this.model.charge;
    let done = 0;
    const points = [{ at: muzzle, speed }];
    const hits: Hit[] = [];
    const path: string[] = [];
    const flyTo = (metres: number) => {
      speed = afterAir(ammo, speed, Math.max(0, metres - done), world.rules.air);
      done = metres;
      points.push({ at: point(metres), speed });
    };
    for (const one of all) {
      if (speed <= 0) break;
      flyTo(one.near);
      const delay = SLOW_MOTION * (one.near / Math.max(one.near, this.model.reach));
      let thick = 0;
      if ('apparatus' in one) {
        const { apparatus, at } = one;
        speed = apparatus.meet(ammo, speed, at, delay, one.way);
        if (apparatus instanceof Target) thick = apparatus.model.millimetres / 1000;
        if (apparatus instanceof Target)
          hits.push({ metres: one.near, on: PLATES[apparatus.model.plate]!.kind });
        if (apparatus instanceof Pendulum) hits.push({ metres: one.near, on: 'soft' });
        if (!(apparatus instanceof Chronograph))
          path.push(`${speed > 0 ? 'atraviesa' : 'se queda en'} ${apparatus.entity.name}`);
      } else if ('pass' in one) {
        thick = one.metres;
        hits.push({ metres: one.near, on: 'gel' });
        const { name } = world.entities.find(({ id }) => id === one.id)!;
        const { leaves, depth, land } = one.pass(ammo, speed);
        const push = scale(along, ammo.mass * (speed - leaves));
        const at = point(one.near);
        this.queue.push({
          left: delay,
          run: () => {
            land();
            world.hit(one.id, at, push, false);
          },
        });
        if (leaves > 0) path.push(`atraviesa ${name}`);
        else
          path.push(
            depth > 0
              ? `se queda en ${name}, a ${Math.round(depth * 1000)} mm`
              : `rebota en ${name}`,
          );
        speed = leaves;
      } else {
        thick = one.metres;
        hits.push({ metres: one.near, on: one.id === null ? 'wall' : { piece: one.id } });
        if (one.id === null) {
          path.push('da en la pared');
          speed = 0;
          const at = point(one.near);
          const size = ammo.diameter * 1.6;
          this.queue.push({
            left: delay,
            run: () => this.keep([{ id: null, at, way: one.faces[0], size }]),
          });
        } else
          speed = this.pierce(world, one, { point: point(one.near), along, speed, delay }, path);
      }
      if (speed <= 0) break;
      done = one.near + thick;
      points.push({ at: point(done), speed });
    }
    if (speed > 0) flyTo(RANGE);
    this.shots++;
    this.flight = { points, hits, age: 0 };
    this.result = null;
    this.queue.push({ left: SLOW_MOTION, run: () => (this.result = path.join(', ')) });
  }

  private keep(added: readonly Mark[]): void {
    this.marks = [...this.marks, ...added].slice(-MARKS);
  }

  /** Da en una pieza cualquiera: devuelve a cuánto sale. */
  private pierce(
    world: Surroundings,
    { id, metres, density, faces }: Obstacle,
    {
      point,
      along,
      speed,
      delay,
    }: {
      readonly point: Vec3;
      readonly along: Vec3;
      readonly speed: number;
      readonly delay: number;
    },
    path: string[],
  ): number {
    const { ammo } = this;
    const entity = world.entities.find((piece) => piece.id === id)!;
    const impact = strike(ammo, plateLike(entity.materialId, density), metres, speed);
    const millimetres = (value: number) => `${Math.max(1, Math.round(value * 1000))} mm`;
    if (impact.shattered) path.push(`rompe ${entity.name}`);
    else if (impact.through) path.push(`atraviesa ${entity.name} (${millimetres(metres)})`);
    else path.push(`se queda en ${entity.name}, a ${millimetres(impact.depth)}`);
    const push = scale(along, ammo.mass * (speed - impact.leaves));
    this.queue.push({
      left: delay,
      run: () => {
        const pose = world.poseOf(entity);
        const size = ammo.diameter * 1.2;
        const mark = (at: Vec3, way: Vec3): Mark => ({
          id: entity.id,
          at: toLocal(pose, at),
          way: alongOf(pose, way),
          size,
        });
        const out = add(point, scale(along, metres));
        const added = [
          mark(point, faces[0]),
          ...(impact.through ? [mark(out, faces[1] ?? along)] : []),
        ];
        if (!impact.shattered) this.keep(added);
        world.hit(entity.id, point, push, impact.shattered);
      },
    });
    return impact.leaves;
  }

  get reading(): ApparatusReading {
    const { mass } = this.ammo;
    const speed = this.ammo.speed * this.model.charge;
    return {
      quantities: [
        { key: 'speed', label: 'Sale a', value: speed, unit: 'm/s' },
        { key: 'energy', label: 'Energía', value: energyOf(mass, speed), unit: 'J' },
        { key: 'mass', label: 'Pesa', value: mass * 1000, unit: 'g' },
        { key: 'shots', label: 'Disparos', value: this.shots, unit: '' },
      ],
      status: this.result ?? 'Listo: pulsa E para disparar',
    };
  }
}

/** Lo que llega al ritmo de la cámara lenta. */
abstract class Awaiting<M extends 'target' | 'chronograph' | 'pendulum'> extends Apparatus<
  ModelOf<M>
> {
  private queue: { left: number; run: () => void }[] = [];
  /** Hueco o cara por la que pasa la bala, en medidas de la pieza. */
  abstract readonly window: { readonly at: Vec3; readonly half: Vec3 };
  /** Devuelve los m/s con los que sigue. */
  abstract meet(ammo: Ammo, speed: number, at: Vec3, delay: number, way: 1 | -1): number;

  protected later(delay: number, run: () => void): void {
    this.queue.push({ left: delay, run });
  }

  step(dt: number, world: Surroundings): void {
    for (const one of this.queue) one.left -= dt;
    const due = this.queue.filter(({ left }) => left <= 0);
    this.queue = this.queue.filter(({ left }) => left > 0);
    for (const { run } of due) run();
    this.move?.(dt, world);
  }

  /** Lo que se mueva, si algo se mueve. */
  protected move?(dt: number, world: Surroundings): void;
}

export interface Hole {
  /** m desde el centro de la placa, a lo largo y hacia arriba. */
  readonly at: readonly [number, number];
  readonly size: number;
  readonly through: boolean;
  readonly depth: number;
  /** Hacia dónde iba la bala, a lo largo del X de la placa. */
  readonly way: 1 | -1;
}

/** Placa a la que se dispara. Cada disparo cuenta como el primero. */
export class Target extends Awaiting<'target'> {
  impact: Impact | null = null;
  holes: readonly Hole[] = [];
  shattered = false;
  private was = this.model;

  get plate() {
    return PLATES[this.model.plate]!;
  }

  get window() {
    const { height, millimetres, lift } = this.model;
    return {
      at: [0, lift, 0] as Vec3,
      half: [millimetres / 2000, height / 2, height / 2] as Vec3,
    };
  }

  private renew(): void {
    this.was = this.model;
    this.impact = null;
    this.holes = [];
    this.shattered = false;
  }

  meet(ammo: Ammo, speed: number, [, y, z]: Vec3, delay: number, way: 1 | -1): number {
    // Rota, el siguiente disparo encuentra otra nueva.
    if (this.shattered) this.renew();
    const impact = strike(ammo, this.plate, this.model.millimetres / 1000, speed);
    const size = ammo.diameter * (impact.through ? 1.1 : 1);
    const hole = { at: [z, y] as const, size, through: impact.through, depth: impact.depth, way };
    this.later(delay, () => {
      this.impact = impact;
      this.shattered ||= impact.shattered;
      this.holes = [...this.holes, hole].slice(-HOLES);
    });
    return impact.leaves;
  }

  protected override move(): void {
    const { was, model } = this;
    if (was.plate !== model.plate || was.millimetres !== model.millimetres) this.renew();
  }

  get reading(): ApparatusReading {
    const { impact } = this;
    const verdict = () => {
      if (!impact) return 'Sin disparos. R: otro material';
      if (impact.shattered) return 'Hecha añicos: al disparar otra vez hay una nueva';
      return impact.through ? 'La ha atravesado' : 'La ha parado';
    };
    return {
      quantities: [
        { key: 'depth', label: 'Ha entrado', value: impact && impact.depth * 1000, unit: 'mm' },
        { key: 'absorbed', label: 'Se queda', value: impact?.absorbed ?? null, unit: 'J' },
        { key: 'enters', label: 'Llega a', value: impact?.enters ?? null, unit: 'm/s' },
        { key: 'leaves', label: 'Sale a', value: impact?.leaves ?? null, unit: 'm/s' },
        {
          key: 'weight',
          label: 'Pesa por m²',
          value: (this.plate.density * this.model.millimetres) / 1000,
          unit: 'kg',
        },
      ],
      status: verdict(),
    };
  }
}

/** Dos barreras de luz: la velocidad sale del tiempo que tarda entre una y otra. */
export class Chronograph extends Awaiting<'chronograph'> {
  private speed: number | null = null;

  get window() {
    const { width, height, lift } = this.model;
    return { at: [0, lift, 0] as Vec3, half: [width / 2, height / 2, width / 2] as Vec3 };
  }

  meet(_ammo: Ammo, speed: number, _at: Vec3, delay: number): number {
    this.later(delay, () => (this.speed = speed));
    return speed;
  }

  get reading(): ApparatusReading {
    const { speed } = this;
    return {
      quantities: [
        { key: 'speed', label: 'Velocidad', value: speed, unit: 'm/s' },
        {
          key: 'time',
          label: 'De barrera a barrera',
          value: speed ? (this.model.width / speed) * 1e6 : null,
          unit: 'µs',
        },
      ],
      ...(speed === null ? { status: 'Esperando a que pase algo' } : {}),
    };
  }
}

/** Péndulo balístico: un bloque colgado en el que la bala se queda clavada. */
export class Pendulum extends Awaiting<'pendulum'> {
  /** rad, y rad/s. */
  angle = 0;
  private spin = 0;
  private rise: number | null = null;
  private most = 0;

  get window() {
    const { size, lift } = this.model;
    return { at: [0, lift, 0] as Vec3, half: [size / 2, size / 2, size / 2] as Vec3 };
  }

  meet({ mass }: Ammo, speed: number, _at: Vec3, delay: number, way: 1 | -1): number {
    const { kilograms, length } = this.model;
    this.later(delay, () => {
      this.spin -= (way * mass * speed) / (mass + kilograms) / length;
      this.most = 0;
    });
    return 0;
  }

  protected override move(dt: number, world: Surroundings): void {
    if (this.angle === 0 && this.spin === 0) return;
    const { length } = this.model;
    const gravity = Math.hypot(...world.rules.gravity);
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      this.spin -= ((gravity / length) * Math.sin(this.angle) * dt) / steps;
      this.angle += (this.spin * dt) / steps;
    }
    this.spin *= Math.exp(-0.12 * dt);
    this.most = Math.max(this.most, Math.abs(this.angle));
    this.rise = length * (1 - Math.cos(this.most));
  }

  get reading(): ApparatusReading {
    return {
      quantities: [
        {
          key: 'rise',
          label: 'Ha subido',
          value: this.rise === null ? null : this.rise * 1000,
          unit: 'mm',
        },
        { key: 'mass', label: 'El bloque pesa', value: this.model.kilograms, unit: 'kg' },
      ],
      ...(this.rise === null ? { status: 'Quieto' } : {}),
    };
  }
}

/** m que subiría con esa bala: para comprobarlo. */
export const expectedRise = (ammo: Ammo, kilograms: number, speed: number, gravity: number) =>
  swingHeight(ammo.mass, kilograms, speed, gravity);

/** s entre dos puntos de la gráfica del horno, y los que guarda. */
const SAMPLES = 160;

/** Horno de ensayo: una cara de la placa, al fuego; la otra, al aire. */
export class FireTest extends Apparatus<ModelOf<'fireTest'>> {
  private slab = this.fresh();
  private was = this.model;
  private pace = 0;
  private every = 5;
  private curve: (readonly [number, number])[] = [];
  lit = false;

  private fresh(): Slab {
    return new Slab(LININGS[this.model.lining]!, this.model.millimetres / 1000);
  }

  get lining() {
    return LININGS[this.model.lining]!;
  }

  get state() {
    const { front, back, lost, time, failed } = this.slab;
    return { front, back, lost, time, failed, fire: this.lit ? standardFire(time) : 20 };
  }

  private restart(): void {
    this.was = this.model;
    this.slab = this.fresh();
    this.curve = [];
    this.every = 5;
  }

  step(dt: number, world: Surroundings): void {
    const { model, was } = this;
    if (was.lining !== model.lining || was.millimetres !== model.millimetres) this.restart();
    this.pace = paceOf(world, this);
    const isActive = world.isActive(this.entity.id);
    // Al apagarlo se cambia la placa por otra nueva.
    if (this.lit && !isActive) this.restart();
    this.lit = isActive;
    if (!isActive) return;
    this.slab.step(dt * this.pace);
    const minutes = this.slab.time / 60;
    if (minutes * 60 >= (this.curve.at(-1)?.[0] ?? -1) * 60 + this.every) {
      this.curve.push([minutes, this.slab.back]);
      if (this.curve.length > SAMPLES) {
        this.curve = this.curve.filter((_, i) => i % 2 === 0);
        this.every *= 2;
      }
    }
  }

  get reading(): ApparatusReading {
    const { back, time, failed, fire } = this.state;
    const reason = { heat: 'pasa el calor', burns: 'se ha quemado', melts: 'se ha fundido' };
    const verdict = () => {
      if (!this.lit) return 'Pulsa E para encenderlo. R: otra placa. Rueda: acelerar';
      if (!failed) return `Aguanta. ${shownPace(this.pace)}`;
      return `Ha fallado a los ${Math.round(failed.at / 60)} min: ${reason[failed.how]}`;
    };
    return {
      quantities: [
        { key: 'back', label: 'Por detrás', value: back, unit: '°C' },
        { key: 'fire', label: 'El fuego', value: fire, unit: '°C' },
        { key: 'minutes', label: 'Tiempo', value: time / 60, unit: 'min' },
        {
          key: 'failed',
          label: 'Ha aguantado',
          value: failed ? failed.at / 60 : null,
          unit: 'min',
        },
        { key: 'limit', label: 'Falla a', value: 20 + ALLOWED, unit: '°C' },
      ],
      status: verdict(),
      ...(this.curve.length > 1 ? { curve: { x: 'min', y: '°C', points: this.curve } } : {}),
    };
  }
}

/** J de cada gramo de TNT, por convenio, y s entre dos cargas. */
const TNT = 4184;
const RELOADS = 2;

/** Carga de ensayo: lo único que se elige es su energía. */
export class Charge extends Apparatus<ModelOf<'charge'>> {
  blasts = 0;
  private wait = 0;
  private wasPressed = false;

  get ready(): boolean {
    return this.wait <= 0;
  }

  step(dt: number, world: Surroundings, others: readonly Apparatus[]): void {
    this.wait -= dt;
    const isPressed = world.controlOf(this.entity) > 0.5;
    const isNew = isPressed && !this.wasPressed;
    this.wasPressed = isPressed;
    if (!isNew || !this.ready) return;
    this.wait = RELOADS;
    this.blasts++;
    const { grams } = this.model;
    const from = world.poseOf(this.entity).position;
    for (const gauge of others) {
      if (!(gauge instanceof PressureGauge)) continue;
      const at = world.poseOf(gauge.entity).position;
      if (world.isShielded(from, at)) continue;
      gauge.feel(grams, Math.hypot(...at.map((n, i) => n - from[i]!)), world.rules.air / 1.2);
    }
    world.blast(this.entity.id, grams * TNT);
  }

  get reading(): ApparatusReading {
    return {
      quantities: [
        { key: 'energy', label: 'Energía', value: (this.model.grams * TNT) / 1000, unit: 'kJ' },
        { key: 'blasts', label: 'Detonaciones', value: this.blasts, unit: '' },
      ],
      status: this.ready ? 'Lista: pulsa E' : 'Cargando otra…',
    };
  }
}

/** Maniquí de gel. Lo que le pasa lo lleva el laboratorio: aquí solo se cuenta. */
export class Dummy extends Apparatus<ModelOf<'dummy'>> {
  private state: DummyReading | null = null;

  step(_dt: number, world: Surroundings): void {
    this.state = world.dummyOf(this.entity.id);
  }

  get reading(): ApparatusReading {
    const { state } = this;
    const value = (read: (known: DummyReading) => number | null) => (state ? read(state) : null);
    return {
      quantities: [
        { key: 'force', label: 'Aceleración', value: value(({ force }) => force), unit: 'g' },
        { key: 'hardest', label: 'La mayor', value: value((one) => one.hardest), unit: 'g' },
        {
          key: 'knock',
          label: 'Peor golpe',
          value: value(({ knock }) => knock * 3.6),
          unit: 'km/h',
        },
        { key: 'shots', label: 'Balas', value: value(({ shots }) => shots), unit: '' },
        { key: 'depth', label: 'La última entró', value: value(({ depth }) => depth), unit: 'mm' },
        { key: 'absorbed', label: 'Se ha quedado', value: value((one) => one.absorbed), unit: 'J' },
        { key: 'peak', label: 'Onda', value: value(({ peak }) => peak), unit: 'kPa' },
        {
          key: 'hottest',
          label: 'Lo más caliente',
          value: value((one) => one.hottest),
          unit: '°C',
        },
        { key: 'left', label: 'Queda', value: value(({ share }) => share * 100), unit: '%' },
      ],
      status: state ? verdictOf(state) : 'Entero',
    };
  }
}

/** Lo peor que le ha pasado, en una frase. */
function verdictOf({ share, burning, missing, peak, hardest, shots, hottest }: DummyReading) {
  if (share <= 0) return 'No queda nada';
  if (burning) return 'Está ardiendo';
  if (missing.length > 3) return 'Está destrozado';
  if (missing.length > 0) return `Ha perdido ${missing.join(', ')}`;
  if (share < 0.97) return 'Le falta gel';
  if (hardest > 80) return 'Un golpe así no lo aguanta nadie';
  if (peak > 200) return 'Una onda así es mortal';
  if (shots > 0) return 'Agujereado';
  if (hardest > 30) return 'Un golpe así deja heridas graves';
  if (peak > 35) return 'Le habría dañado los oídos';
  return hottest > 60 ? 'Se está ablandando' : 'Entero';
}

/** Sensor que guarda el pico de la última onda. */
export class PressureGauge extends Apparatus<ModelOf<'pressureGauge'>> {
  private peak: number | null = null;
  private away: number | null = null;

  step(): void {}

  /** `share`: parte del aire normal; sin aire no hay onda. */
  feel(grams: number, metres: number, share: number): void {
    this.away = metres;
    this.peak = share > 0.01 ? overpressure(grams, metres) * share : 0;
  }

  get reading(): ApparatusReading {
    const { peak, away } = this;
    const harm = () => {
      if (peak === null) return 'Esperando una onda';
      if (peak < 2) return 'Solo se oye';
      if (peak < 7) return 'Rompería ventanas';
      if (peak < 35) return 'Dañaría los oídos y tiraría tabiques';
      if (peak < 200) return 'Tiraría una casa';
      return 'Mortal';
    };
    return {
      quantities: [
        { key: 'peak', label: 'Pico', value: peak, unit: 'kPa' },
        { key: 'away', label: 'Estaba a', value: away, unit: 'm' },
      ],
      status: harm(),
    };
  }
}
