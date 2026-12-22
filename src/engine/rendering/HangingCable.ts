import { add, distance, dot, scale, subtract, type Vec3 } from '@/core/math';

export interface CablePlug {
  readonly point: Vec3;
  /** Unitario: hacia dónde sale del borne. */
  readonly direction: Vec3;
}

/** Altura de lo que hay justo debajo de un punto; null si no hay nada cerca. */
export type GroundBelow = (point: Vec3) => number | null;

const JOINTS = 26;
const STEP = 1 / 60;
const ITERATIONS = 24;
const GRAVITY = 9.81;
/** Parte de la velocidad que conserva en cada paso: un cable no se balancea mucho. */
const DAMPING = 0.9;
/** Y rozando con aquello en lo que se apoya. */
const GRIP = 0.35;
/** Lo que sobra de cable, y radios que sale recto de cada borne. */
const SLACK = 1.2;
const EXIT = 9;
/** Un cable no se dobla en pico: entre un nudo y el segundo queda al menos esta parte de su largo. */
const STIFFNESS = 0.93;
/** m por paso por debajo de los que se da por quieto. */
const STILL = 2e-5;
/** Pasos que se adelantan al tenderlo, para que aparezca ya caído. */
const SETTLING = 150;
/** Se mira por encima del punto, para sacarlo de lo que se haya hundido. */
const PEEK = 0.06;

/**
 * Forma de un cable eléctrico: nudos con peso unidos por tramos que no se estiran. Sigue a sus
 * bornes, cuelga y se apoya. Solo para la vista: no empuja nada.
 */
export class HangingCable {
  readonly points: Vec3[] = [];
  private before: Vec3[] = [];
  private span = 0;
  private ends: readonly [CablePlug, CablePlug] | null = null;
  private asleep = false;

  /** `radius`: m. Uno fino, como los de la mesa, sale menos recto. */
  constructor(
    private readonly radius: number,
    private readonly slack = SLACK,
  ) {}

  /** Lo lleva a donde están ahora sus bornes. false si no ha cambiado nada. */
  update(from: CablePlug, to: CablePlug, ground: GroundBelow): boolean {
    const moved = this.ends ? Math.max(gapOf(this.ends[0], from), gapOf(this.ends[1], to)) : 1;
    this.ends = [from, to];
    const stretch = this.lengthFor(from, to);
    // Se ha construido en otro sitio: se tiende de nuevo.
    if (moved > 0.25 || this.points.length === 0) {
      this.lay(from, to);
      for (let i = 0; i < SETTLING && !this.asleep; i++) this.step(ground);
      this.asleep = false;
      return true;
    }
    if (moved > 1e-6) this.asleep = false;
    // Si los bornes se alejan, da más cable: no tira de ellos.
    this.span = Math.max(this.span, stretch / (JOINTS - 1));
    if (this.asleep) return false;
    this.step(ground);
    return true;
  }

  /** Algo de lo que hay debajo puede haber cambiado. */
  wake(): void {
    this.asleep = false;
  }

  private exitOf({ point, direction }: CablePlug): Vec3 {
    return add(point, scale(direction, EXIT * this.radius));
  }

  private lengthFor(from: CablePlug, to: CablePlug): number {
    const gap = distance(this.exitOf(from), this.exitOf(to));
    return gap * this.slack + 4 * EXIT * this.radius;
  }

  private lay(from: CablePlug, to: CablePlug): void {
    const [start, end] = [this.exitOf(from), this.exitOf(to)];
    this.span = this.lengthFor(from, to) / (JOINTS - 1);
    this.asleep = false;
    this.points.length = 0;
    for (let i = 0; i < JOINTS; i++) {
      const t = i / (JOINTS - 1);
      // Un poco hacia un lado: así lo que sobra no queda amontonado en línea recta.
      const side = Math.sin(t * Math.PI) * 0.06 * distance(start, end);
      const flat = subtract(end, start);
      const across: Vec3 = [-flat[2], 0, flat[0]];
      const wide = Math.hypot(...across) || 1;
      const base = add(scale(start, 1 - t), scale(end, t));
      this.points.push(add(base, scale(across, side / wide)));
    }
    this.pin();
    this.before = [...this.points];
  }

  /** El borne y el primer tramo, recto, no se mueven. */
  private pin(): void {
    const [from, to] = this.ends!;
    const last = JOINTS - 1;
    this.points[0] = from.point;
    this.points[1] = add(from.point, scale(from.direction, this.leadOf()));
    this.points[last] = to.point;
    this.points[last - 1] = add(to.point, scale(to.direction, this.leadOf()));
  }

  private leadOf = () => Math.min(this.span, EXIT * this.radius);

  private step(ground: GroundBelow): void {
    const { points, before } = this;
    const last = JOINTS - 1;
    const old = [...points];
    // La altura de apoyo apenas cambia dentro de un paso: se pregunta una vez por nudo.
    const floors: (number | null)[] = points.map(() => null);
    for (let i = 2; i < last - 1; i++) {
      const [x, y, z] = points[i]!;
      const height = ground([x, y + PEEK, z]);
      floors[i] = height === null ? null : height + this.radius;
      const drift = scale(subtract(points[i]!, before[i]!), DAMPING);
      points[i] = add(add(points[i]!, drift), [0, -GRAVITY * STEP * STEP, 0]);
    }
    this.before = old;
    this.pin();
    for (let k = 0; k < ITERATIONS; k++) {
      // De ida y de vuelta: siempre en el mismo sentido, colgaría torcido.
      for (let n = 1; n < last - 1; n++) {
        const i = k % 2 === 0 ? n : last - 1 - n;
        this.join(i, i + 1, this.span, false);
      }
      for (let i = 0; i < last - 1; i++) this.join(i, i + 2, 2 * this.span * STIFFNESS, true);
      for (let i = 2; i < last - 1; i++) {
        const [floor, [x, y, z]] = [floors[i], points[i]!];
        if (floor === null || floor === undefined || y >= floor) continue;
        const [px, , pz] = this.before[i]!;
        points[i] = [px + (x - px) * (1 - GRIP), floor, pz + (z - pz) * (1 - GRIP)];
      }
    }
    const swing = Math.max(...points.map((point, i) => distance(point, old[i]!)));
    this.asleep = swing < STILL;
  }

  /** Lleva dos nudos a su distancia. `apart`: solo si están más cerca. */
  private join(i: number, j: number, wanted: number, apart: boolean): void {
    const [a, b] = [this.points[i]!, this.points[j]!];
    const offset = subtract(b, a);
    const length = Math.hypot(...offset);
    if (length < 1e-9 || (apart && length >= wanted)) return;
    const [freeA, freeB] = [this.isFree(i), this.isFree(j)];
    const shares = Number(freeA) + Number(freeB);
    if (shares === 0) return;
    const fix = scale(offset, (length - wanted) / length / shares);
    if (freeA) this.points[i] = add(a, fix);
    if (freeB) this.points[j] = subtract(b, fix);
  }

  private isFree = (i: number) => i > 1 && i < JOINTS - 2;
}

const gapOf = (a: CablePlug, b: CablePlug) =>
  distance(a.point, b.point) + Math.hypot(...subtract(a.direction, b.direction)) * 0.1;

/** Largo de una línea de puntos, en metros. */
export const lengthOf = (points: readonly Vec3[]) =>
  points.reduce((sum, point, i) => (i === 0 ? 0 : sum + distance(point, points[i - 1]!)), 0);

/** Coseno del ángulo más cerrado de una línea de puntos: 1, recta; 0, en ángulo recto. */
export const sharpestBend = (points: readonly Vec3[]) =>
  points.reduce((worst, point, i) => {
    const [previous, next] = [points[i - 1], points[i + 1]];
    if (!previous || !next) return worst;
    const [u, v] = [subtract(point, previous), subtract(next, point)];
    return Math.min(worst, dot(u, v) / (Math.hypot(...u) * Math.hypot(...v) || 1));
  }, 1);
