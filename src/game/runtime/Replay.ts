import { interpolate, type Transform, type Vec3 } from '@/core/math';
import type { EntityId } from '@/entities/types';
import type { Apparatus } from '@/systems/apparatus';
import { mixPose, type TrebuchetPose } from '@/systems/mechanics/trebuchet';
import type { WheelState } from '@/systems/vehicles/Vehicle';
import type { DummyFrame, Splash } from './Dummies';
import type { Dented } from './Dents';
import type { Bang } from './GameRuntime';

/** s que se guardan. */
export const REPLAY_KEEPS = 15;
/** Lo deprisa que se puede ver, respecto a la realidad. */
export const REPLAY_SPEEDS = [0.02, 0.05, 0.1, 0.25, 0.5, 1] as const;
/** m que no se recorren en un paso: ha cambiado de sitio de golpe. */
const LEAP = 12;
/** Pasos que tienen que pasar para contar que algo estaba quieto entre dos momentos. */
const STILL = 1.5;

interface Key<T> {
  readonly time: number;
  readonly value: T;
}

/** Lo que ha ido valiendo algo. Solo guarda los cambios. */
export class Track<T> {
  private keys: Key<T>[] = [];

  get last(): T | undefined {
    return this.keys.at(-1)?.value;
  }

  push(time: number, value: T): void {
    this.keys.push({ time, value });
  }

  /** Olvida lo de antes de un momento, menos lo que valía entonces. */
  trim(before: number): void {
    // De vez en cuando, y no una a una.
    if (this.keys.length < 2 || this.keys[1]!.time > before - 1) return;
    const first = this.keys.findIndex(({ time }) => time > before);
    this.keys.splice(0, (first < 0 ? this.keys.length : first) - 1);
  }

  /** Lo que valía, lo que iba a valer, y de 0 a 1 lo cerca que estaba de eso. */
  at(time: number, step: number): { now: T; next: T; share: number } | null {
    const { keys } = this;
    if (keys.length === 0) return null;
    let [low, high] = [0, keys.length - 1];
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (keys[middle]!.time <= time) low = middle;
      else high = middle - 1;
    }
    const [now, next] = [keys[low]!, keys[low + 1]];
    if (!next || now.time > time) return { now: now.value, next: now.value, share: 0 };
    // Quieto hasta el último paso, se empieza a mover entonces.
    const from = next.time - now.time > step * STILL ? next.time - step : now.time;
    const share = Math.max(0, (time - from) / (next.time - from));
    return { now: now.value, next: next.value, share };
  }
}

interface PieceFrame {
  readonly pose: Transform;
  readonly gone: boolean;
  readonly wheels: readonly WheelState[] | null;
  readonly dented: Dented | null;
}

interface PlayerFrame {
  readonly eye: Vec3;
  readonly riding: EntityId | null;
  readonly standing: boolean;
}

const isSame = (a: Transform, b: Transform) =>
  a === b ||
  (a.position.every((n, i) => Math.abs(n - b.position[i]!) < 1e-6) &&
    a.rotation.every((n, i) => Math.abs(n - b.rotation[i]!) < 1e-6));

/** Entre dos posturas; si hay un salto entre ellas, la primera. */
export function between(now: Transform, next: Transform, share: number): Transform {
  if (share <= 0) return now;
  const far = Math.hypot(...now.position.map((n, i) => n - next.position[i]!));
  return far > LEAP ? now : interpolate(now, next, share);
}

/** Los últimos segundos del laboratorio, para volver a verlos despacio y desde donde se quiera. */
export class Replay {
  isOn = false;
  isPlaying = false;
  speed: number = 0.25;
  /** s del momento que se ve, y del último que se ha guardado. */
  at = 0;
  private end = 0;
  private start = 0;
  private step = 1 / 60;
  /** Se ha saltado a otro momento: lo que ha pasado entre medias no se oye. */
  hasJumped = false;
  private jumps = false;
  private readonly pieces = new Map<EntityId, Track<PieceFrame>>();
  private readonly dummies = new Map<EntityId, Track<DummyFrame>>();
  private readonly devices = new Map<EntityId, Track<Apparatus>>();
  private readonly signs = new Map<EntityId, readonly unknown[]>();
  private readonly player = new Track<PlayerFrame>();
  private readonly catapult = new Track<TrebuchetPose>();
  private bangs: Key<Bang>[] = [];
  private splashes: Key<Splash>[] = [];
  private dueBangs: Bang[] = [];
  private dueSplashes: Splash[] = [];

  /** s que hay guardados. */
  get length(): number {
    return this.end - this.start;
  }

  /** s que faltan para el final. */
  get left(): number {
    return this.end - this.at;
  }

  // ---------- Guardar ----------
  /** Un paso más: lo que se guarde a continuación es de ahora. */
  tick(dt: number): void {
    this.step = dt;
    this.end += dt;
    this.start = Math.max(this.start, this.end - REPLAY_KEEPS);
  }

  keepPiece(id: EntityId, frame: PieceFrame): void {
    const track = this.trackOf(this.pieces, id);
    const { last } = track;
    const isKnown =
      last?.gone === frame.gone && isSame(last.pose, frame.pose) && !frame.wheels && !last.wheels;
    if (!isKnown) track.push(this.end, frame);
    track.trim(this.start);
  }

  keepDummy(id: EntityId, frame: DummyFrame): void {
    const track = this.trackOf(this.dummies, id);
    const { last } = track;
    const isKnown =
      last !== undefined &&
      last.bag === frame.bag &&
      last.isBelted === frame.isBelted &&
      last.isSnapped === frame.isSnapped &&
      last.lumps.length === frame.lumps.length &&
      frame.lumps.every((lump, i) => {
        if (last.lumps[i] !== lump) return false;
        const [now, before] = [frame.poses.get(lump), last.poses.get(lump)];
        return now === before || Boolean(before && now?.every((one, k) => isSame(one, before[k]!)));
      });
    if (!isKnown) track.push(this.end, frame);
    track.trim(this.start);
  }

  /** Un aparato, si ha cambiado algo de lo que se ve de él. */
  keepDevice(id: EntityId, sign: readonly unknown[], copy: () => Apparatus): void {
    const track = this.trackOf(this.devices, id);
    const known = this.signs.get(id);
    if (known?.length !== sign.length || sign.some((one, i) => one !== known[i])) {
      this.signs.set(id, sign);
      track.push(this.end, copy());
    }
    track.trim(this.start);
  }

  keepCatapult(pose: TrebuchetPose | null): void {
    const [now, last] = [pose?.load, this.catapult.last?.load];
    const [weight, was] = [pose?.weight, this.catapult.last?.weight];
    if (pose && (now![0] !== last?.[0] || now![1] !== last?.[1] || weight![1] !== was?.[1]))
      this.catapult.push(this.end, pose);
    this.catapult.trim(this.start);
  }

  get catapultPose(): TrebuchetPose | null {
    const found = this.catapult.at(this.at, this.step);
    if (!found) return null;
    return mixPose(found.now, found.next, found.share);
  }

  keepPlayer(frame: PlayerFrame): void {
    const { last } = this.player;
    if (
      last?.riding !== frame.riding ||
      last.standing !== frame.standing ||
      last.eye.some((n, i) => Math.abs(n - frame.eye[i]!) > 1e-5)
    )
      this.player.push(this.end, frame);
    this.player.trim(this.start);
  }

  keepBangs(all: readonly Bang[]): void {
    this.bangs = this.withNew(this.bangs, all);
  }

  keepSplashes(all: readonly Splash[]): void {
    this.splashes = this.withNew(this.splashes, all);
  }

  private withNew<T>(known: Key<T>[], all: readonly T[]): Key<T>[] {
    if (all.length === 0) return known;
    const added = all.map((value) => ({ time: this.end, value }));
    return [...known.filter(({ time }) => time > this.start), ...added];
  }

  private trackOf<T>(all: Map<EntityId, Track<T>>, id: EntityId): Track<T> {
    let track = all.get(id);
    if (!track) all.set(id, (track = new Track<T>()));
    return track;
  }

  // ---------- Ver ----------
  /** Empieza unos segundos antes del final. */
  open(seconds: number): void {
    this.isOn = this.isPlaying = true;
    this.at = Math.max(this.start, this.end - seconds);
    this.jumps = true;
  }

  close(): void {
    this.isOn = this.isPlaying = false;
    this.dueBangs = [];
    this.dueSplashes = [];
    this.jumps = true;
  }

  /** Va a otro momento, tantos s más allá. */
  seek(change: number): void {
    this.at = Math.min(this.end, Math.max(this.start, this.at + change));
    this.jumps = true;
  }

  /** En cada imagen, antes que nada: s de la realidad que han pasado. */
  advance(seconds: number): void {
    this.hasJumped = this.jumps;
    this.jumps = false;
    if (!this.isOn || !this.isPlaying) return;
    const from = this.at;
    this.at = Math.min(this.end, from + seconds * this.speed);
    const isDue = ({ time }: { time: number }) => time > from && time <= this.at;
    this.dueBangs.push(...this.bangs.filter(isDue).map(({ value }) => value));
    this.dueSplashes.push(...this.splashes.filter(isDue).map(({ value }) => value));
    if (this.at >= this.end) this.isPlaying = false;
  }

  /** Lo que ha estallado desde la última imagen. */
  takeBangs(): Bang[] {
    return this.dueBangs.splice(0);
  }

  takeSplashes(): Splash[] {
    return this.dueSplashes.splice(0);
  }

  /** Dónde estaba una pieza; null si no se ha movido. */
  poseOf(id: EntityId): Transform | null {
    const found = this.pieces.get(id)?.at(this.at, this.step);
    return found ? between(found.now.pose, found.next.pose, found.share) : null;
  }

  isGone(id: EntityId): boolean | null {
    return this.pieces.get(id)?.at(this.at, this.step)?.now.gone ?? null;
  }

  dentOf(id: EntityId): Dented | null {
    return this.pieces.get(id)?.at(this.at, this.step)?.now.dented ?? null;
  }

  wheelsOf(id: EntityId): readonly WheelState[] | null {
    return this.pieces.get(id)?.at(this.at, this.step)?.now.wheels ?? null;
  }

  deviceOf(id: EntityId): Apparatus | null {
    return this.devices.get(id)?.at(this.at, this.step)?.now ?? null;
  }

  dummyOf(id: EntityId): { now: DummyFrame; next: DummyFrame; share: number } | null {
    return this.dummies.get(id)?.at(this.at, this.step) ?? null;
  }

  get seen(): { readonly eye: Vec3; readonly riding: EntityId | null; standing: boolean } | null {
    const found = this.player.at(this.at, this.step);
    if (!found) return null;
    const { now, next, share } = found;
    const rotation = [0, 0, 0, 1] as const;
    const eye = between({ position: now.eye, rotation }, { position: next.eye, rotation }, share);
    return { ...now, eye: eye.position };
  }

  /** Lo que se mueve en ese momento y queda más cerca de donde se mira. */
  moverNear(from: Vec3, along: Vec3): EntityId | null {
    let best: { id: EntityId; off: number } | null = null;
    for (const [id, track] of this.pieces) {
      const found = track.at(this.at, this.step);
      const pose = this.poseOf(id);
      if (!found || !pose || found.now.gone || isSame(found.now.pose, found.next.pose)) continue;
      const way = pose.position.map((n, i) => n - from[i]!);
      const far = Math.hypot(...way);
      const off = 1 - way.reduce((sum, n, i) => sum + n * along[i]!, 0) / Math.max(far, 1e-6);
      if (off < 0.3 && (!best || off < best.off)) best = { id, off };
    }
    return best?.id ?? null;
  }
}
