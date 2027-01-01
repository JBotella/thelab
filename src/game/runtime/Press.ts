import { clamp, lerp, type Vec3 } from '@/core/math';
import { PRESS, punchOf, supportOf } from '@/game/level/press';
import {
  crushForce,
  CRUSHABLES,
  yieldForce,
  yieldStrain,
  type Crushable,
} from '@/systems/materials/crushing';
import type { PlacedPiece } from '@/systems/materials/crushLaws';
import type { EntityId } from '@/entities/types';

/** Lo que se ha medido de una pieza. */
export interface PressRecord {
  /** Parte de su altura que ha bajado, y N. */
  readonly samples: readonly (readonly [number, number])[];
  /** N a los que ha cedido o se ha roto; null si aún no. */
  readonly yielded: number | null;
  readonly strain: number;
  /** N como mucho, y J gastados. */
  readonly most: number;
  readonly energy: number;
}

/** Una pieza del laboratorio, o una hecha a medida, puesta en la prensa. */
export interface OwnSpecimen {
  readonly is: Crushable;
  /** Las piezas que se ha llevado; ninguna, si está hecha a medida. */
  readonly ids: readonly EntityId[];
  /** Sus formas, con el centro de su base en el origen. */
  readonly pieces: readonly PlacedPiece[];
}

/** m/s en vacío, y parte de la altura de la pieza por segundo cuando ya la toca. */
const FAST = 0.55;
const SLOW = 1 / 9;
/** Parte de la altura entre dos puntos de la gráfica. */
const FINE = 0.004;
/** Lo más que se puede dejar plano. */
const FLAT = 0.955;
/** Parte de su altura por segundo a la que vuelve la goma. */
const SPRINGS = 1.6;
const FRESH: PressRecord = { samples: [], yielded: null, strain: 0, most: 0, energy: 0 };

/** La prensa: baja el plato, y apunta la fuerza que opone lo que hay debajo. */
export class Press {
  /** Índice en CRUSHABLES; −1, una pieza del laboratorio. */
  kind = 0;
  /** La del laboratorio que hay puesta. */
  own: OwnSpecimen | null = null;
  phase: 'idle' | 'down' | 'up' = 'idle';
  /** Altura de la cara de abajo del plato. */
  private head: number = PRESS.top;
  private before = this.head;
  /** N ahora mismo. */
  force = 0;
  record: PressRecord = FRESH;
  isBroken = false;
  /** s desde que se ha roto. */
  age = 0;
  /** Ha parado porque no puede más, o porque ya no queda nada que aplastar. */
  hasMaxed = false;
  /** N con los que se para, y veces lo deprisa que va de serie. */
  limit: number = PRESS.most;
  pace = 1;
  /** No hay nada puesto: espera una pieza del jugador. */
  isEmpty = false;
  /** Sube con cada pieza nueva. */
  pieces = 0;

  /** Lo que hay puesto es del jugador. */
  get isMine(): boolean {
    return this.own !== null && this.own.ids.length > 0;
  }

  get specimen(): Crushable {
    return this.own?.is ?? CRUSHABLES[this.kind]!;
  }

  /** m de altura que tiene ahora la pieza. */
  get left(): number {
    return this.specimen.height * (1 - this.record.strain);
  }

  get isMoving(): boolean {
    return this.phase !== 'idle';
  }

  /** Altura a la que se dibuja la cara de abajo del plato. */
  headAt(alpha: number): number {
    return lerp(this.before, this.head, alpha);
  }

  /** m del plato a lo que sostiene la pieza. */
  private get gap(): number {
    return this.head - this.shut;
  }
  /** Altura del plato con la pieza del todo plana. */
  private get shut(): number {
    return supportOf(this.specimen) + punchOf(this.specimen);
  }

  /** La bomba de aceite: cuanto más aprieta, más grave y más fuerte. */
  get hums() {
    if (!this.isMoving) return [];
    const load = this.force / PRESS.most;
    const at: Vec3 = [PRESS.x - 3.1, 1, PRESS.z + 1.2];
    return [{ at, level: 0.45 + 0.5 * Math.sqrt(load), pitch: 105 - 40 * Math.sqrt(load) }];
  }

  /** Pone una pieza nueva. */
  load(kind: number): void {
    this.kind = kind;
    this.own = null;
    this.change();
  }

  /** Pone una pieza del laboratorio. */
  loadOwn(own: OwnSpecimen): void {
    this.kind = -1;
    this.own = own;
    this.change();
  }

  /** Quita lo que haya. */
  clear(): void {
    this.load(Math.max(0, this.kind));
    this.isEmpty = true;
  }

  private change(): void {
    this.isEmpty = false;
    this.renew();
    if (this.phase === 'down') this.phase = 'up';
  }

  /** Otra igual, sin estrenar. */
  renew(): void {
    this.record = FRESH;
    this.force = 0;
    this.isBroken = false;
    this.hasMaxed = false;
    this.age = 0;
    this.pieces++;
  }

  press(): void {
    if (this.isEmpty) return;
    this.hasMaxed = false;
    this.phase = 'down';
  }

  raise(): void {
    this.phase = 'up';
  }

  step(real: number): void {
    const dt = real * this.pace;
    this.before = this.head;
    if (this.isBroken) this.age += real;
    const { specimen } = this;
    const { height } = specimen;
    if (specimen.kind === 'rubber' && this.phase !== 'down' && this.record.strain > 0) {
      // Empuja el plato mientras sube, y recupera su forma.
      const strain = Math.max(this.record.strain - SPRINGS * dt, 1 - this.gap / height, 0);
      this.record = { ...this.record, strain };
      this.force = this.gap <= this.left + 1e-6 ? crushForce(specimen, strain) : 0;
    } else if (this.phase !== 'down') this.force = 0;
    if (this.phase === 'idle') return;
    if (this.phase === 'up') {
      this.head = Math.min(PRESS.top, this.head + FAST * dt);
      if (this.head === PRESS.top) this.phase = 'idle';
      return;
    }
    const touching = this.shut + this.left;
    if (this.head > touching) {
      this.head = Math.max(touching, this.head - FAST * dt);
      return;
    }
    this.squeeze(height * SLOW * dt);
  }

  /** Baja `by` m con la pieza cogida. */
  private squeeze(by: number): void {
    const { specimen, record } = this;
    const strain = clamp(record.strain + by / specimen.height, 0, FLAT);
    const limit = yieldForce(specimen);
    const gives = yieldStrain(specimen);
    const isYielding = limit !== null && record.yielded === null && strain >= gives;
    let force = crushForce(specimen, strain, this.isBroken);
    const fresh: (readonly [number, number])[] = [];
    if (isYielding) {
      fresh.push([gives, limit]);
      if (specimen.kind === 'brittle') {
        this.isBroken = true;
        force = crushForce(specimen, strain, true);
        fresh.push([gives, force]);
      }
    }
    if (force >= this.limit || strain >= FLAT) {
      this.hasMaxed = true;
      this.force = Math.min(force, this.limit);
      this.record = { ...record, most: Math.max(record.most, this.force) };
      this.phase = 'up';
      return;
    }
    const last = record.samples.at(-1);
    if (!last) fresh.unshift([0, 0]);
    if (!last || fresh.length > 0 || strain - last[0] >= FINE) fresh.push([strain, force]);
    this.record = {
      samples: fresh.length > 0 ? [...record.samples, ...fresh] : record.samples,
      yielded: isYielding ? limit : record.yielded,
      strain,
      most: Math.max(record.most, force, isYielding ? limit : 0),
      energy:
        record.energy + ((this.force + force) / 2) * (strain - record.strain) * specimen.height,
    };
    this.force = force;
    this.head = this.shut + specimen.height * (1 - strain);
  }
}
