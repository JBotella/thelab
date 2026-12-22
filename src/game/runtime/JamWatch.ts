import { dot, rotate, subtract, ZERO, type Vec3 } from '@/core/math';
import type { DynamicBody } from '@/engine/physics/DynamicBody';
import type { Contact } from '@/engine/physics/PhysicsWorld';
import type { EntityId } from '@/entities/types';
import { jammedPieces, type Clash, type Jam, type Rub } from '@/systems/mechanics/jams';

/** Un motor se da por atascado si no llega a esta parte de la velocidad que busca… */
const STALLED = 0.5;
/** …durante estos segundos. Antes puede estar arrancando algo pesado. */
const PATIENCE = 1;
/** rad/s. Por debajo, al motor no se le está pidiendo nada. */
const IDLE_SPEED = 0.01;
/**
 * m que tiene que avanzar un vástago para no darlo por parado. Sube tan despacio como le deje su
 * carga, y el peso lo hace temblar: cuenta lo que avanza, no su velocidad.
 */
const PROGRESS = 1e-3;
/** m/s. Por debajo, por la tubería no pasa agua con la que moverse. */
const TRICKLE = 1e-3;
/** m que le pueden faltar a un vástago para estar en un tope. */
const AT_STOP = 5e-3;
/** Un contacto con menos parte que esta de la fuerza del mayor no es lo que frena. */
const WEAK = 0.2;
/** Vertical de la normal a partir de la cual una pieza está apoyada en otra. */
const RESTING = 0.7;

/** Bisagra que mueve un motor. */
export interface Drive {
  readonly a: DynamicBody | null;
  readonly b: DynamicBody | null;
  /** Al empezar, en el mundo. */
  readonly axis: Vec3;
  /** rad/s que busca ahora el motor. */
  readonly target: () => number;
}

/** Vástago que mueve un cilindro. */
export interface Ram {
  readonly cylinder: EntityId;
  readonly load: EntityId;
  readonly body: DynamicBody;
  readonly stroke: number;
  readonly state: () => RamState;
  /** m/s a los que saldría sin carga. Con el agua cortada, ninguno. */
  readonly free: () => number;
}

export interface RamState {
  /** Hacia dónde se mueve `body` cuando sale el vástago, en el mundo. */
  readonly out: Vec3;
  /** m que ha salido. */
  readonly extension: number;
  /** N, positivos si empuja hacia fuera. */
  readonly force: number;
}

/** rad/s de `a` respecto a `b` alrededor del eje de su bisagra. */
export function spinOf({ a, b, axis }: Omit<Drive, 'target'>): number {
  const along = rotate((a ?? b)!.rotation, axis);
  return dot(subtract(a?.angularVelocity ?? ZERO, b?.angularVelocity ?? ZERO), along);
}

/** Como `spinOf`, pero de media en el último paso: con ella salen las cuentas de energía. */
export function meanSpinOf({ a, b, axis }: Omit<Drive, 'target'>, dt: number): number {
  const along = rotate((a ?? b)!.rotation, axis);
  return (a?.meanSpin(along, dt) ?? 0) - (b?.meanSpin(along, dt) ?? 0);
}

/** Lo que ese giro tiene de más respecto al que conoce el motor de física. */
export function hiddenSpinOf({ a, b, axis }: Omit<Drive, 'target'>): number {
  const along = rotate((a ?? b)!.rotation, axis);
  return (a?.hiddenSpin(along) ?? 0) - (b?.hiddenSpin(along) ?? 0);
}

interface Watched {
  readonly drives: readonly Drive[];
  readonly rams: readonly Ram[];
  readonly clashes: readonly Clash[];
  readonly bodies: readonly DynamicBody[];
  /** Los que giran en un sitio fijo. Un coche, en cambio, se apoya en el suelo para andar. */
  readonly mounted: ReadonlySet<DynamicBody>;
  readonly isMember: (id: EntityId) => boolean;
  readonly contactsOf: (body: DynamicBody) => readonly Contact[];
}

type Brakes = (body: DynamicBody, contact: Contact) => boolean;

/** Cuánto lleva parado algo que debería moverse, y por qué. */
class Stall {
  private time = 0;
  private found: readonly Jam[] = [];

  step(stuck: boolean, dt: number): void {
    this.time = stuck ? this.time + dt : 0;
  }

  /** Ya lleva parado lo bastante como para buscar la causa. */
  get waiting(): boolean {
    return this.time > PATIENCE;
  }

  /** Al empujar, el contacto va y viene: lo encontrado vale mientras siga atascado. */
  explain(find: () => readonly Jam[], stuck = true): readonly Jam[] {
    if (!this.waiting || !stuck) this.found = [];
    else if (this.found.length === 0) this.found = find();
    return this.found;
  }
}

/** Vigila los motores y cilindros de un mecanismo y, si no pueden con él, averigua qué lo frena. */
export class JamWatch {
  private readonly drives: readonly Stall[];
  private readonly rams: readonly Stall[];
  /** Dónde estaba cada vástago la última vez que avanzó. */
  private readonly marks: number[];
  private dt = 0;

  constructor(private readonly watched: Watched) {
    this.drives = watched.drives.map(() => new Stall());
    this.rams = watched.rams.map(() => new Stall());
    this.marks = watched.rams.map(() => 0);
  }

  step(dt: number): void {
    this.dt = dt;
    this.watched.drives.forEach((drive, i) => {
      const target = drive.target();
      const slow = Math.abs(target) > IDLE_SPEED && spinOf(drive) / target < STALLED;
      this.drives[i]!.step(slow, dt);
    });
    this.watched.rams.forEach(({ state }, i) => {
      const { extension } = state();
      const still = Math.abs(extension - this.marks[i]!) < PROGRESS;
      if (!still) this.marks[i] = extension;
      this.rams[i]!.step(still, dt);
    });
  }

  /** Lo que lo frena ahora. Los contactos solo se miran si algo está atascado. */
  get jams(): readonly Jam[] {
    const { drives, rams, clashes } = this.watched;
    // Una contradicción no necesita esperar: no puede girar de ninguna manera.
    const driven = drives.some(({ target }) => Math.abs(target()) > IDLE_SPEED);
    if (driven && clashes.length > 0) return clashes;
    const jams = [
      ...this.drives.flatMap((stall) => stall.explain(() => this.findRubs(this.brakes))),
      ...rams.flatMap((ram, i) => {
        // Parado puede estar también porque ha llegado al final, o porque nadie le manda agua.
        const free = this.rams[i]!.waiting ? ram.free() : 0;
        const { extension } = ram.state();
        const left = free > 0 ? ram.stroke - extension : extension;
        const stuck = Math.abs(free) > TRICKLE && left > AT_STOP;
        return this.rams[i]!.explain(() => this.explainRam(ram, Math.sign(free)), stuck);
      }),
    ];
    // Dos motores del mismo mecanismo se paran por lo mismo.
    return [...new Map(jams.map((jam) => [[...jammedPieces(jam)].sort().join(), jam])).values()];
  }

  /** `sense`: 1 si quiere salir y -1 si quiere recogerse. */
  private explainRam(ram: Ram, sense: number): readonly Jam[] {
    const { cylinder, load, body, stroke } = ram;
    const { out, extension, force } = ram.state();
    const rubs = this.findRubs(
      (other, contact) => {
        const ahead = other === body ? dot(contact.normal, out) * sense : 0;
        // Lo que tiene debajo lo sostiene, no lo frena; lo que tiene delante, sí.
        if (ahead < -RESTING) return false;
        return ahead > RESTING ? !this.isLoose(contact) : this.brakes(other, contact);
      },
      Math.abs(force) * this.dt * WEAK,
    );
    if (rubs.length > 0) return rubs;
    // A medio camino, sin nada que estorbe, el agua y la carga están en equilibrio.
    const travelled = sense > 0 ? extension : stroke - extension;
    return travelled < AT_STOP
      ? [{ kind: 'overload', cylinder, load, force: Math.abs(force) }]
      : [];
  }

  /** `least`: N·s por debajo de los que un contacto no explica nada. */
  private findRubs(brakes: Brakes, least = 0): Rub[] {
    const { bodies, contactsOf } = this.watched;
    const strongest = new Map<string, Contact>();
    for (const body of bodies) {
      for (const contact of contactsOf(body)) {
        if (!brakes(body, contact)) continue;
        const key = [contact.tag, contact.other ?? ''].sort().join();
        if (contact.impulse > (strongest.get(key)?.impulse ?? 0)) strongest.set(key, contact);
      }
    }
    const contacts = [...strongest.values()];
    const most = Math.max(0, ...contacts.map(({ impulse }) => impulse));
    return contacts
      .filter(({ impulse }) => impulse >= Math.max(most * WEAK, least))
      .map(({ tag, other, point }) => ({ kind: 'rub', a: tag, b: other, point }));
  }

  /** Estar apoyado no es rozar: ni un coche en el suelo, ni la carga de una plataforma. */
  private readonly brakes: Brakes = (body, contact) =>
    Math.abs(contact.normal[1]) < RESTING ||
    (this.watched.mounted.has(body) && !this.isLoose(contact));

  /** Algo suelto que se lleva encima o por delante, sin ser del mecanismo. */
  private isLoose({ movable, other }: Contact): boolean {
    return movable && other !== null && !this.watched.isMember(other);
  }
}
