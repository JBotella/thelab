import { dot, rotate, subtract, ZERO, type Vec3 } from '@/core/math';
import type { DynamicBody } from '@/engine/physics/DynamicBody';
import type { Contact } from '@/engine/physics/PhysicsWorld';
import type { EntityId } from '@/entities/types';
import type { Clash, Jam, Rub } from '@/systems/mechanics/jams';

/** Un motor se da por atascado si no llega a esta parte de la velocidad que busca… */
const STALLED = 0.5;
/** …durante estos segundos. Antes puede estar arrancando algo pesado. */
const PATIENCE = 1;
/** rad/s. Por debajo, al motor no se le está pidiendo nada. */
const IDLE_SPEED = 0.01;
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

/** rad/s de `a` respecto a `b` alrededor del eje de su bisagra. */
export function spinOf({ a, b, axis }: Omit<Drive, 'target'>): number {
  const along = rotate((a ?? b)!.rotation, axis);
  return dot(subtract(a?.angularVelocity ?? ZERO, b?.angularVelocity ?? ZERO), along);
}

interface Watched {
  readonly drives: readonly Drive[];
  readonly clashes: readonly Clash[];
  readonly bodies: readonly DynamicBody[];
  /** Los que giran en un sitio fijo. Un coche, en cambio, se apoya en el suelo para andar. */
  readonly mounted: ReadonlySet<DynamicBody>;
  readonly isMember: (id: EntityId) => boolean;
  readonly contactsOf: (body: DynamicBody) => readonly Contact[];
}

/** Vigila los motores de un mecanismo y, si no pueden con él, averigua qué lo frena. */
export class JamWatch {
  private readonly stalled: number[];
  private found: readonly Rub[] = [];

  constructor(private readonly watched: Watched) {
    this.stalled = watched.drives.map(() => 0);
  }

  step(dt: number): void {
    this.watched.drives.forEach((drive, i) => {
      const target = drive.target();
      const slow = Math.abs(target) > IDLE_SPEED && spinOf(drive) / target < STALLED;
      this.stalled[i] = slow ? this.stalled[i]! + dt : 0;
    });
  }

  /** Lo que lo frena ahora. Los contactos solo se miran si algún motor está atascado. */
  get jams(): readonly Jam[] {
    const { drives, clashes } = this.watched;
    // Una contradicción no necesita esperar: no puede girar de ninguna manera.
    const driven = drives.some(({ target }) => Math.abs(target()) > IDLE_SPEED);
    if (driven && clashes.length > 0) return clashes;
    if (!this.stalled.some((time) => time > PATIENCE)) this.found = [];
    // Al empujar, el contacto va y viene: lo encontrado vale mientras siga atascado.
    else if (this.found.length === 0) this.found = this.findRubs();
    return this.found;
  }

  private findRubs(): Rub[] {
    const { bodies, contactsOf } = this.watched;
    const strongest = new Map<string, Contact>();
    for (const body of bodies) {
      for (const contact of contactsOf(body)) {
        if (!this.brakes(body, contact)) continue;
        const key = [contact.tag, contact.other ?? ''].sort().join();
        if (contact.impulse > (strongest.get(key)?.impulse ?? 0)) strongest.set(key, contact);
      }
    }
    const contacts = [...strongest.values()];
    const most = Math.max(0, ...contacts.map(({ impulse }) => impulse));
    return contacts
      .filter(({ impulse }) => impulse >= most * WEAK)
      .map(({ tag, other, point }) => ({ kind: 'rub', a: tag, b: other, point }));
  }

  /** Estar apoyado no es rozar: ni un coche en el suelo, ni la carga de una plataforma. */
  private brakes(body: DynamicBody, { other, normal, movable }: Contact): boolean {
    if (Math.abs(normal[1]) < RESTING) return true;
    const loose = movable && other !== null && !this.watched.isMember(other);
    return this.watched.mounted.has(body) && !loose;
  }
}
