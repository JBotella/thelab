import { add, clamp, distance, dot, scale, subtract, type Vec3 } from '@/core/math';

export interface CablePlug {
  readonly point: Vec3;
  /** Unitario: hacia dónde sale del borne. */
  readonly direction: Vec3;
}

/** Un punto de una superficie y hacia dónde mira. */
export interface Surface {
  readonly point: Vec3;
  readonly normal: Vec3;
}
/** Superficies a menos de `reach` m de un punto, o que lo tienen dentro. */
export type SurfacesNear = (point: Vec3, reach: number) => readonly Surface[];

interface Contact extends Surface {
  /** Entre qué nudos está: el mismo dos veces, o los dos de un tramo. */
  readonly between: readonly [number, number];
}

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
/** Un cable no se dobla en pico: el radio de su curva más cerrada, en radios suyos. */
const BEND = 14;
/** Lo que puede girar en cada nudo por eso, en radianes, como poco y como mucho. */
const TURN = [0.42, 0.85] as const;
/** m sobre aquello en lo que se apoya, como poco: los tapetes de las mesas no son sólidos. */
const LIFT = 0.0036;
/** m de tramo por debajo de los que basta con mirar los nudos: ya están muy juntos. */
const FINE = 0.025;
/** m por paso por debajo de los que se da por quieto. */
const STILL = 2e-5;
/** Pasos que se adelantan al tenderlo, para que aparezca ya caído. */
const SETTLING = 150;
/** m de margen al buscar con qué choca: lo que puede moverse en un paso. */
const REACH = 0.02;
/** Rodeos que se prueban al tenderlo: hacia un lado y hacia arriba, en partes de su distancia. */
const DETOURS: readonly (readonly [side: number, up: number])[] = [
  [0.06, 0],
  [-0.06, 0],
  [0.25, 0],
  [-0.25, 0],
  [0.06, 0.25],
  [0.5, 0.1],
  [-0.5, 0.1],
  [0.06, 0.6],
  [0.06, 1.2],
];

/**
 * Forma de un cable eléctrico: nudos con peso unidos por tramos que no se estiran. Sigue a sus
 * bornes, cuelga, se apoya y rodea lo que encuentra. Solo para la vista: no empuja nada.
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
  update(from: CablePlug, to: CablePlug, near: SurfacesNear): boolean {
    const moved = this.ends ? Math.max(gapOf(this.ends[0], from), gapOf(this.ends[1], to)) : 1;
    this.ends = [from, to];
    const stretch = this.lengthFor(from, to);
    // Se ha construido en otro sitio: se tiende de nuevo.
    if (moved > 0.25 || this.points.length === 0) {
      this.lay(from, to, near);
      for (let i = 0; i < SETTLING && !this.asleep; i++) this.step(near);
      this.asleep = false;
      return true;
    }
    if (moved > 1e-6) this.asleep = false;
    // Si los bornes se alejan, da más cable: no tira de ellos.
    this.span = Math.max(this.span, stretch / (JOINTS - 1));
    if (this.asleep) return false;
    this.step(near);
    return true;
  }

  /** Algo de lo que tiene al lado puede haber cambiado. */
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

  /** Por el rodeo más corto que no atraviese nada; si todos chocan, por el que menos. */
  private lay(from: CablePlug, to: CablePlug, near: SurfacesNear): void {
    const [start, end] = [this.exitOf(from), this.exitOf(to)];
    let best: { path: Vec3[]; hits: number } | undefined;
    for (const detour of DETOURS) {
      const path = pathOf(start, end, detour);
      const hits = path.filter((point) =>
        near(point, this.radius).some(({ normal, point: surface }) => {
          return dot(subtract(point, surface), normal) < this.radius * 0.5;
        }),
      ).length;
      if (hits < (best?.hits ?? Infinity)) best = { path, hits };
      if (hits === 0) break;
    }
    this.asleep = false;
    this.points.splice(0, Infinity, ...best!.path);
    const around = lengthOf(best!.path) + 2 * EXIT * this.radius;
    this.span = Math.max(this.lengthFor(from, to), around) / (JOINTS - 1);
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

  private step(near: SurfacesNear): void {
    const { points, before } = this;
    const last = JOINTS - 1;
    const old = [...points];
    for (let i = 2; i < last - 1; i++) {
      const drift = scale(subtract(points[i]!, before[i]!), DAMPING);
      points[i] = add(add(points[i]!, drift), [0, -GRAVITY * STEP * STEP, 0]);
    }
    this.before = old;
    this.pin();
    // Con qué choca apenas cambia dentro de un paso: se pregunta una vez.
    const contacts = this.contacts(near);
    // Lo cerca que pueden quedar dos nudos sin girar de más.
    const turn = clamp(this.span / (BEND * this.radius), ...TURN);
    const near2 = 2 * this.span * Math.cos(turn / 2);
    const near3 = this.span * (1 + 2 * Math.cos(turn));
    for (let k = 0; k < ITERATIONS; k++) {
      // De ida y de vuelta: siempre en el mismo sentido, colgaría torcido.
      for (let n = 1; n < last - 1; n++) {
        const i = k % 2 === 0 ? n : last - 1 - n;
        this.join(i, i + 1, this.span, false);
      }
      for (let i = 0; i < last - 1; i++) this.join(i, i + 2, near2, true);
      // Y a tres nudos vista, para repartir la curva en vez de hacer un codo.
      for (let i = 0; i < last - 2; i++) this.join(i, i + 3, near3, true);
      for (const contact of contacts) this.push(contact);
    }
    const swing = Math.max(...points.map((point, i) => distance(point, old[i]!)));
    this.asleep = swing < STILL;
  }

  /** Lo que tocan los nudos y el medio de cada tramo: así un tramo no corta una esquina. */
  private contacts(near: SurfacesNear): Contact[] {
    const found: Contact[] = [];
    for (let i = 1; i < JOINTS - 2; i++) {
      for (const between of [[i, i] as const, [i, i + 1] as const]) {
        if (!between.some(this.isFree)) continue;
        if (between[0] !== between[1] && this.span < FINE) continue;
        const at = this.middleOf(between);
        for (const surface of near(at, this.radius + REACH)) found.push({ ...surface, between });
      }
    }
    return found;
  }

  private middleOf([i, j]: Contact['between']): Vec3 {
    return scale(add(this.points[i]!, this.points[j]!), 0.5);
  }

  /** Saca de una superficie lo que se haya metido, y ahí roza. */
  private push({ point, normal, between }: Contact): void {
    const depth =
      Math.max(this.radius, LIFT) - dot(subtract(this.middleOf(between), point), normal);
    if (depth <= 0) return;
    const free = [...new Set(between)].filter(this.isFree);
    // Si un nudo del tramo está sujeto, el otro se mueve el doble.
    const share = between[0] !== between[1] && free.length === 1 ? 2 : 1;
    for (const i of free) {
      const moved = add(this.points[i]!, scale(normal, depth * share));
      const slide = subtract(moved, this.before[i]!);
      const flat = subtract(slide, scale(normal, dot(slide, normal)));
      this.points[i] = subtract(moved, scale(flat, GRIP));
    }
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

/** De un punto a otro, separándose por el camino de la línea recta. */
function pathOf(start: Vec3, end: Vec3, [side, up]: readonly [number, number]): Vec3[] {
  const offset = subtract(end, start);
  const far = Math.hypot(...offset);
  const wide = Math.hypot(offset[0], offset[2]) || 1;
  const away: Vec3 = [(-offset[2] / wide) * side * far, up * far, (offset[0] / wide) * side * far];
  return Array.from({ length: JOINTS }, (_, i) => {
    const t = i / (JOINTS - 1);
    // Sube y baja deprisa, para librar algo ancho.
    const bulge = up > 0 ? Math.sqrt(Math.sin(t * Math.PI)) : Math.sin(t * Math.PI);
    return add(add(start, scale(offset, t)), scale(away, bulge));
  });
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
