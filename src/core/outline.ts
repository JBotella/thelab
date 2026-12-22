/** Punto de un contorno plano: x y z, en m. */
export type Point2 = readonly [x: number, z: number];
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

/** El mismo contorno, partido en pocos trozos convexos: lo que la física sabe hacer chocar. */
export function convexParts(outline: Outline, holes: readonly Outline[] = []): Outline[] {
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
