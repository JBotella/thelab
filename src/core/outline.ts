/** Punto de un contorno plano: x y z, en m. */
export type Point2 = readonly [x: number, z: number];
/** Puntos por lado con los que se busca el más metido. */
const PROBES = 24;
export type Outline = readonly Point2[];

const EPSILON = 1e-9;
/** m: un trozo más estrecho no se nota al tocarlo, y la física no sabe qué hacer con él. */
const SLIVER = 1e-5;

/** Doble del área del triángulo; positiva si gira de X hacia Z. */
const turn = (a: Point2, b: Point2, c: Point2) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const same = (a: Point2, b: Point2) =>
  Math.abs(a[0] - b[0]) < EPSILON && Math.abs(a[1] - b[1]) < EPSILON;
const next = <T>(list: readonly T[], i: number) => list[(i + 1) % list.length]!;
export const span = (a: Point2, b: Point2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Esquina de un dibujo, con lo que se curva el lado que sale de ella. */
export interface Corner {
  readonly at: Point2;
  /** m de radio con los que se redondea, si sus dos lados son rectos. */
  readonly round?: number;
  /** Cuánto se separa de la recta el lado que va a la siguiente, respecto a su largo. */
  readonly bulge?: number;
}

/** rad entre dos puntos seguidos de una curva. */
const BEND = Math.PI / 14;

/** Puntos intermedios de un arco. Abombado hacia fuera si el contorno gira de X hacia Z. */
function arc(a: Point2, b: Point2, bulge: number): Point2[] {
  const length = span(a, b);
  if (!bulge || length < EPSILON) return [];
  const along = [(b[0] - a[0]) / length, (b[1] - a[1]) / length] as const;
  const sweep = 4 * Math.atan(2 * bulge);
  const radius = length / (2 * Math.sin(sweep / 2));
  const count = Math.max(6, Math.ceil(Math.abs(sweep) / BEND));
  return Array.from({ length: count - 1 }, (_, i): Point2 => {
    const angle = ((i + 1) / count - 0.5) * sweep;
    const [on, out] = [radius * Math.sin(angle), bulge * length + radius * (Math.cos(angle) - 1)];
    return [
      (a[0] + b[0]) / 2 + along[0] * on + along[1] * out,
      (a[1] + b[1]) / 2 + along[1] * on - along[0] * out,
    ];
  });
}

/** Una esquina redondeada. Si el radio no cabe, el mayor que quepa. */
function fillet(before: Point2, at: Point2, after: Point2, round: number): Point2[] {
  const toward = (end: Point2) => {
    const length = span(at, end);
    return { length, x: (end[0] - at[0]) / length, z: (end[1] - at[1]) / length };
  };
  const [one, other] = [toward(before), toward(after)];
  const half = Math.acos(Math.min(1, Math.max(-1, one.x * other.x + one.z * other.z))) / 2;
  if (!(half > 0.02 && half < Math.PI / 2 - 0.02)) return [at];
  const cut = Math.min(round / Math.tan(half), one.length * 0.499, other.length * 0.499);
  const start: Point2 = [at[0] + one.x * cut, at[1] + one.z * cut];
  const end: Point2 = [at[0] + other.x * cut, at[1] + other.z * cut];
  const side = turn(before, at, after) > 0 ? 1 : -1;
  // El arco gira lo que le falta a la esquina para ser recta.
  const bulge = (side * Math.tan((Math.PI - 2 * half) / 4)) / 2;
  return [start, ...arc(start, end, bulge), end];
}

/** El contorno de un dibujo, con sus curvas hechas de tramos cortos. */
export function curve(corners: readonly Corner[]): Outline {
  return corners.flatMap(({ at, round = 0, bulge = 0 }, i) => {
    const [before, after] = [corners.at(i - 1)!, next(corners, i)];
    const isRound = round > 0 && !bulge && !before.bulge && corners.length > 2;
    const corner = isRound ? fillet(before.at, at, after.at, round) : [at];
    return [...corner, ...arc(at, after.at, bulge)];
  });
}

export const signedArea = (outline: Outline): number =>
  outline.reduce((sum, a, i) => {
    const b = next(outline, i);
    return sum + a[0] * b[1] - b[0] * a[1];
  }, 0) / 2;

/** m² de un contorno con agujeros. */
export const outlineArea = (outline: Outline, holes: readonly Outline[] = []): number =>
  Math.abs(signedArea(outline)) - holes.reduce((sum, hole) => sum + Math.abs(signedArea(hole)), 0);

/** Con el material siempre al mismo lado: el borde en un sentido y los agujeros en el otro. */
export const oriented = (outline: Outline, isHole = false): Outline =>
  signedArea(outline) > 0 === isHole ? outline.toReversed() : outline;

/** Un punto lo más metido posible en el contorno, lejos de sus bordes y de sus agujeros. */
export function deepestPoint(outline: Outline, holes: readonly Outline[] = []): Point2 {
  const range = (axis: 0 | 1) => {
    const values = outline.map((point) => point[axis]);
    return [Math.min(...values), Math.max(...values)] as const;
  };
  const [[left, right], [top, bottom]] = [range(0), range(1)];
  const edges = [outline, ...holes].flatMap((ring) =>
    ring.map((a, i) => [a, next(ring, i)] as const),
  );
  const away = (p: Point2) =>
    Math.min(
      ...edges.map(([a, b]) => {
        const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
        const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / Math.max(dx * dx + dz * dz, 1e-12);
        const s = Math.min(1, Math.max(0, t));
        return Math.hypot(p[0] - a[0] - dx * s, p[1] - a[1] - dz * s);
      }),
    );
  let [best, most]: [Point2, number] = [outline[0]!, 0];
  for (let i = 0; i < PROBES; i++) {
    for (let j = 0; j < PROBES; j++) {
      const point: Point2 = [
        left + ((i + 0.5) / PROBES) * (right - left),
        top + ((j + 0.5) / PROBES) * (bottom - top),
      ];
      if (!isInside(point, outline) || holes.some((hole) => isInside(point, hole))) continue;
      const room = away(point);
      if (room > most + 1e-9) [best, most] = [point, room];
    }
  }
  return best;
}

export function isInside([x, z]: Point2, outline: Outline): boolean {
  let inside = false;
  outline.forEach(([ax, az], i) => {
    const [bx, bz] = next(outline, i);
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) inside = !inside;
  });
  return inside;
}

/** El punto está en el segmento, contando sus extremos. */
const isOn = (p: Point2, a: Point2, b: Point2) =>
  Math.abs(turn(a, b, p)) <= EPSILON * Math.max(span(a, b), EPSILON) &&
  (p[0] - a[0]) * (p[0] - b[0]) + (p[1] - a[1]) * (p[1] - b[1]) <= EPSILON * EPSILON;

/** Dos segmentos se cruzan o se tocan. */
function meet(a: Point2, b: Point2, c: Point2, d: Point2): boolean {
  const [s, t] = [turn(a, b, c) * turn(a, b, d), turn(c, d, a) * turn(c, d, b)];
  if (s < 0 && t < 0) return true;
  return isOn(c, a, b) || isOn(d, a, b) || isOn(a, c, d) || isOn(b, c, d);
}

/** Por qué no se puede hacer una pieza con este contorno; null si se puede. */
export function outlineFlaw(outline: Outline, holes: readonly Outline[] = []): string | null {
  if (outline.length < 3) return 'Hacen falta al menos tres puntos.';
  const count = outline.length;
  for (let i = 0; i < count; i++) {
    const [a, b] = [outline[i]!, next(outline, i)];
    if (same(a, b)) return 'Hay dos puntos en el mismo sitio.';
    // Dos lados seguidos solo pueden pisarse si uno vuelve por encima del otro.
    const c = next(outline, i + 1);
    if (isOn(c, a, b) || isOn(a, b, c)) return 'Un lado vuelve por encima del anterior.';
    for (let j = i + 2; j < count; j++) {
      if (i === 0 && j === count - 1) continue;
      if (meet(a, b, outline[j]!, next(outline, j))) return 'El contorno se cruza consigo mismo.';
    }
  }
  const crosses = (one: Outline, other: Outline) =>
    one.some((a, i) => other.some((c, j) => meet(a, next(one, i), c, next(other, j))));
  for (const [i, hole] of holes.entries()) {
    if (!isInside(hole[0]!, outline) || crosses(hole, outline)) {
      return 'Un agujero se sale del contorno.';
    }
    const touches = (other: Outline) =>
      crosses(hole, other) || isInside(hole[0]!, other) || isInside(other[0]!, hole);
    if (holes.slice(i + 1).some(touches)) return 'Dos agujeros se tocan.';
  }
  return null;
}

/** El interior del contorno, en el punto `i`, queda hacia `p`. */
function opensTo(ring: Outline, i: number, p: Point2): boolean {
  const [before, at, after] = [ring.at(i - 1)!, ring[i]!, next(ring, i)];
  const [fromAfter, toBefore] = [turn(at, after, p) >= 0, turn(before, at, p) >= 0];
  return turn(before, at, after) >= 0 ? fromAfter && toBefore : fromAfter || toBefore;
}

/** Une cada agujero al borde con un corte de ida y vuelta: queda un solo contorno. */
function withoutHoles(outline: Outline, holes: readonly Outline[]): Outline {
  let ring = oriented(outline);
  const left = holes
    .map((hole) => oriented(hole, true))
    .sort((a, b) => Math.max(...b.map(([x]) => x)) - Math.max(...a.map(([x]) => x)));
  while (left.length > 0) {
    const hole = left.shift()!;
    const walls = [ring, hole, ...left];
    const isClear = (a: Point2, b: Point2) =>
      walls.every((wall) =>
        wall.every((c, i) => {
          const d = next(wall, i);
          if ([c, d].some((end) => same(end, a) || same(end, b))) return true;
          return !meet(a, b, c, d);
        }),
      );
    let best: { at: number; from: number; length: number } | null = null;
    for (const [at, point] of ring.entries()) {
      for (const [from, start] of hole.entries()) {
        const length = span(point, start);
        if (best && length >= best.length) continue;
        if (!opensTo(ring, at, start) || !opensTo(hole, from, point)) continue;
        if (isClear(point, start)) best = { at, from, length };
      }
    }
    if (!best) continue;
    const { at, from } = best;
    ring = [
      ...ring.slice(0, at + 1),
      ...hole.slice(from),
      ...hole.slice(0, from + 1),
      ...ring.slice(at),
    ];
  }
  return ring;
}

type Triangle = readonly [Point2, Point2, Point2];

/** Triángulos que llenan el contorno menos sus agujeros. Quita una esquina cada vez. */
export function triangulate(outline: Outline, holes: readonly Outline[] = []): Triangle[] {
  const ring = [...withoutHoles(outline, holes)];
  const found: Triangle[] = [];
  const isEar = (i: number) => {
    const [a, b, c] = [ring.at(i - 1)!, ring[i]!, next(ring, i)];
    if (turn(a, b, c) <= 0) return false;
    return ring.every(
      (p) =>
        same(p, a) ||
        same(p, b) ||
        same(p, c) ||
        turn(a, b, p) < 0 ||
        turn(b, c, p) < 0 ||
        turn(c, a, p) < 0,
    );
  };
  while (ring.length > 2) {
    // Lo que no hace esquina no aporta nada.
    const flat = ring.findIndex(
      (b, i) => Math.abs(turn(ring.at(i - 1)!, b, next(ring, i))) < EPSILON * EPSILON,
    );
    if (flat >= 0) {
      ring.splice(flat, 1);
      continue;
    }
    // De las que valen, la menos afilada: las astillas son malas para la física.
    let [ear, sharpest] = [-1, Infinity];
    for (let i = 0; i < ring.length; i++) {
      const [a, c] = [ring.at(i - 1)!, next(ring, i)];
      const length = span(a, c);
      if (length < sharpest && isEar(i)) [ear, sharpest] = [i, length];
    }
    if (ear < 0) break;
    found.push([ring.at(ear - 1)!, ring[ear]!, next(ring, ear)]);
    ring.splice(ear, 1);
  }
  return found;
}

const isConvex = (ring: Outline) =>
  ring.every((b, i) => turn(ring.at(i - 1)!, b, next(ring, i)) >= -EPSILON * EPSILON) &&
  ring.every((p, i) => ring.every((q, j) => i === j || !same(p, q)));

/** Los dos, juntos por un lado que comparten, si lo que sale es convexo. */
function joined(one: Outline, other: Outline): Outline | null {
  for (const [i, a] of one.entries()) {
    const b = next(one, i);
    const j = other.findIndex((p, k) => same(p, b) && same(next(other, k), a));
    if (j < 0) continue;
    const around = (ring: Outline, from: number) => [...ring.slice(from), ...ring.slice(0, from)];
    // Desde b hasta a por el primero, y desde a hasta b por el segundo, sin repetirlos.
    const ring = [
      ...around(one, (i + 1) % one.length),
      ...around(other, (j + 1) % other.length).slice(1, -1),
    ];
    if (isConvex(ring)) return ring;
  }
  return null;
}

const split = new WeakMap<Outline, { holes: readonly Outline[]; parts: Outline[] }>();

/** El mismo contorno, partido en pocos trozos convexos: lo que la física sabe hacer chocar. */
export function convexParts(outline: Outline, holes: readonly Outline[] = []): readonly Outline[] {
  const before = split.get(outline);
  if (before && (before.holes === holes || before.holes.length + holes.length === 0)) {
    return before.parts;
  }
  const parts = findParts(outline, holes);
  split.set(outline, { holes, parts });
  return parts;
}

function findParts(outline: Outline, holes: readonly Outline[]): Outline[] {
  const done: Outline[] = [];
  const left: Outline[] = triangulate(outline, holes);
  while (left.length > 0) {
    let part = left.shift()!;
    for (let i = 0; i < left.length; i++) {
      const whole = joined(part, left[i]!);
      if (!whole) continue;
      part = whole;
      left.splice(i, 1);
      i = -1;
    }
    done.push(part);
  }
  return done.filter((part) => {
    const longest = Math.max(...part.map((a, i) => span(a, next(part, i))));
    return outlineArea(part) / longest > SLIVER;
  });
}

/** m³ de lo que barre un contorno de radio y altura al dar una vuelta: el camino de su centro. */
export function turnedVolume(outline: Outline): number {
  const moment = outline.reduce((sum, a, i) => {
    const b = next(outline, i);
    return sum + (a[0] + b[0]) * (a[0] * b[1] - b[0] * a[1]);
  }, 0);
  return (Math.abs(moment) / 6) * 2 * Math.PI;
}
