import { BufferGeometry, Color, Float32BufferAttribute, Uint16BufferAttribute } from 'three';
import type { Vec3 } from '@/core/math';
import { getMaterial } from '@/materials/catalog';
import {
  CELL,
  jointsOf,
  nearestPart,
  toPiece,
  type Figure,
  type Joint,
} from '@/systems/ballistics/figure';
import type { Gel } from '@/systems/ballistics/gel';

/** Puntos de la malla por cada cubito de gel, en cada eje. */
const FINE = 2;
const STEP = CELL / FINE;
/** Lo que se nota en la superficie cada parte de cubito que falta, en m. */
const EATEN = CELL * 1.7;
/** m que se dejan ver rotas las heridas grandes: no quedan lisas. */
const ROUGH = 0.006;

const [CLEAN, CHAR, HAZE] = [
  [0.74, 0.36, 0.115],
  [0.035, 0.024, 0.018],
  [0.8, 0.6, 0.38],
] as const;

/** De cada cubito, 0 si está cerca de la piel; si no, si queda fuera (1) o dentro (−1). */
function sidesOf(body: Figure): Int8Array {
  const [sx, sy, sz] = body.stride;
  const sides = new Int8Array(body.solid.length);
  for (let cell = 0; cell < sides.length; cell++) {
    let sum = 0;
    for (const c of [-sz, 0, sz])
      for (const b of [-sy, 0, sy])
        for (const a of [-sx, 0, sx]) sum += body.solid[cell + a + b + c] ?? 0;
    sides[cell] = sum === 0 ? 1 : sum === 27 && body.depth[cell]! > CELL * 1.5 ? -1 : 0;
  }
  return sides;
}

const placeOf = ({ count }: Figure, cell: number): Vec3 => [
  cell % count[0],
  Math.floor(cell / count[0]) % count[1],
  Math.floor(cell / (count[0] * count[1])),
];

interface Skin {
  readonly count: Vec3;
  readonly skin: Float32Array;
  readonly sides: Int8Array;
}
/** m a la piel del cuerpo entero en cada punto de la malla: solo se calcula una vez. */
const skins = new WeakMap<Figure, Skin>();
function skinOf(body: Figure) {
  const found = skins.get(body);
  if (found) return found;
  const count = body.count.map((n) => n * FINE + 1) as unknown as Vec3;
  const skin = new Float32Array(count[0] * count[1] * count[2]);
  const { corner } = body;
  const sides = sidesOf(body);
  const at = (n: number, axis: 0 | 1 | 2) => Math.min(body.count[axis] - 1, Math.floor(n / FINE));
  let n = 0;
  for (let k = 0; k < count[2]; k++)
    for (let j = 0; j < count[1]; j++)
      for (let i = 0; i < count[0]; i++, n++) {
        // Lejos de la piel da igual a cuánto esté.
        const side = sides[at(i, 0) + at(j, 1) * body.stride[1] + at(k, 2) * body.stride[2]]!;
        if (side !== 0) {
          skin[n] = side;
          continue;
        }
        skin[n] = body.skinAt([corner[0] + i * STEP, corner[1] + j * STEP, corner[2] + k * STEP]);
      }
  const made = { count, skin, sides };
  skins.set(body, made);
  return made;
}

/** Los cubitos de fuera del cuerpo toman lo que les queda a los de al lado: así la piel no se hunde. */
function spreadOut(body: Figure, far: Int8Array, values: Float32Array): Float32Array {
  const all = Float32Array.from(values);
  let edge = Uint8Array.from(body.solid);
  const [x, y, z] = body.stride;
  for (let turn = 0; turn < 1; turn++) {
    const next = Uint8Array.from(edge);
    for (let cell = z + y + 1; cell < all.length - z - y - 1; cell++) {
      if (edge[cell] || far[cell] === 1) continue;
      let [sum, weight] = [0, 0];
      for (const c of [-z, 0, z])
        for (const b of [-y, 0, y])
          for (const a of [-x, 0, x]) {
            const near = cell + a + b + c;
            if (!edge[near]) continue;
            sum += all[near]!;
            weight++;
          }
      if (weight === 0) continue;
      all[cell] = sum / weight;
      next[cell] = 1;
    }
    edge = next;
  }
  for (let cell = 0; cell < all.length; cell++) if (!edge[cell]) all[cell] = 1;
  return all;
}

/** m a cada lado de una unión en los que la piel va con las dos partes, y m de la unión a los que se nota. */
const FOLDS = 0.045;
const NEARBY = 0.27;

/**
 * Con qué partes se mueve un punto de la piel, y cuánto con cada una: donde se dobla, va entre las
 * dos y no se abre. `own`: la suya; `has`: las que le quedan.
 */
export function weigh(
  body: Figure,
  at: Vec3,
  own: number,
  joints: readonly Joint[],
  has: ReadonlySet<number>,
): { readonly parts: number[]; readonly weights: number[] } {
  const parts = [own, 0, 0, 0];
  const weights = [1, 0, 0, 0];
  let count = 1;
  let away: number | null = null;
  for (const joint of joints) {
    if (joint.a !== own && joint.b !== own) continue;
    const other = joint.a === own ? joint.b : joint.a;
    if (!has.has(other) || count > 3) continue;
    if (Math.hypot(at[0] - joint.at[0], at[1] - joint.at[1], at[2] - joint.at[2]) > NEARBY)
      continue;
    away ??= body.awayFrom(at, own);
    const share = 1 - Math.max(0, body.awayFrom(at, other) - away) / FOLDS;
    if (share <= 0) continue;
    parts[count] = other;
    weights[count++] = share;
  }
  const sum = weights.reduce((a, b) => a + b, 0);
  return { parts, weights: weights.map((one) => one / sum) };
}

const smooth = (n: number) => n * n * (3 - 2 * n);

/**
 * La piel de lo que queda de un maniquí, en el sistema de su pieza: la de su cuerpo, menos lo que se
 * ha perdido. Va por cubitos, con un punto en cada uno que cruza la piel (surface nets).
 */
export function createGel(gel: Gel): BufferGeometry {
  const { body, height } = gel;
  const { count, skin, sides } = skinOf(body);
  const [left, char, haze] = [gel.left, gel.char, gel.haze].map((one) =>
    spreadOut(body, sides, one),
  ) as [Float32Array, Float32Array, Float32Array];
  const isWhole = gel.version === 0;
  const { stuff } = gel;
  const visual = getMaterial(stuff.materialId).visual;
  const clean: readonly number[] = stuff.isGel ? CLEAN : new Color(visual.color).toArray();
  // El gel se enturbia; lo demás solo se rasca un poco.
  const hazed = stuff.isGel ? HAZE : clean.map((n) => n * 0.6);
  const clear = stuff.isGel ? 0.62 : (visual.opacity ?? 1);
  const partsLeft = gel.parts;
  const has = new Set(partsLeft);
  const joints = jointsOf(gel.posture);
  const [sy, sz] = body.stride.slice(1) as [number, number];
  /** El valor de una rejilla de cubitos entre sus centros. */
  const between = (values: Float32Array, i: number, j: number, k: number) => {
    const at = (n: number, most: number) => Math.min(most - 1.001, Math.max(0, n / FINE - 0.5));
    const [x, y, z] = [at(i, body.count[0]), at(j, body.count[1]), at(k, body.count[2])];
    const [a, b, c] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    const [u, v, w] = [x - a, y - b, z - c];
    const start = a + b * sy + c * sz;
    const row = (n: number) => values[n]! * (1 - u) + values[n + 1]! * u;
    const face = (n: number) => row(n) * (1 - v) + row(n + sy) * v;
    return face(start) * (1 - w) + face(start + sz) * w;
  };
  const [nx, ny] = count;
  const [dy, dz] = [nx, nx * ny];
  const field = Float32Array.from(skin);
  const { solid } = body;
  /** Cubitos por los que puede pasar la piel: los de la suya, y los que han perdido algo. */
  const active: number[] = [];
  for (let cell = sz + sy + 1; cell < solid.length - sz - sy - 1; cell++) {
    let touched = false;
    if (!isWhole)
      for (let c = -sz; c <= sz && !touched; c += sz)
        for (let b = -sy; b <= sy && !touched; b += sy)
          for (let a = -1; a <= 1 && !touched; a++) {
            const near = cell + a + b + c;
            touched = solid[near] === 1 && left[near]! < 0.98;
          }
    if (sides[cell] === 0 || touched) active.push(cell);
    if (!touched || sides[cell] === 1) continue;
    const [ci, cj, ck] = placeOf(body, cell);
    for (let k = ck * FINE; k < ck * FINE + FINE; k++)
      for (let j = cj * FINE; j < cj * FINE + FINE; j++)
        for (let i = ci * FINE; i < ci * FINE + FINE; i++) {
          const n = i + j * dy + k * dz;
          const own = skin[n]!;
          // Fuera del cuerpo no hay nada que quitar.
          if (own > STEP * 2) continue;
          const rest = between(left, i, j, k);
          if (rest > 0.98) continue;
          const uneven = Math.sin(i * 1.9 + j * 2.7) * Math.sin(j * 1.3 - k * 2.3) * ROUGH;
          field[n] = Math.max(own, (0.5 - rest) * EATEN + uneven * (1 - rest));
        }
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const bones: number[] = [];
  const weights: number[] = [];
  const own = new Int32Array(field.length).fill(-1);
  const corners = [0, 1, dy, dy + 1, dz, dz + 1, dz + dy, dz + dy + 1];
  for (const cell of active) {
    const [ci, cj, ck] = placeOf(body, cell);
    /** Su parte del cuerpo; se busca la primera vez que pasa por aquí la piel. */
    let part = solid[cell] && has.has(body.part[cell]!) ? body.part[cell]! : -1;
    for (let k = ck * FINE; k < ck * FINE + FINE; k++)
      for (let j = cj * FINE; j < cj * FINE + FINE; j++)
        for (let i = ci * FINE; i < ci * FINE + FINE; i++) {
          const n = i + j * dy + k * dz;
          let inside = 0;
          for (const corner of corners) if (field[n + corner]! < 0) inside++;
          if (inside === 0 || inside === 8) continue;
          // El punto medio de por donde la piel corta sus aristas.
          let [x, y, z, cuts] = [0, 0, 0, 0];
          for (let a = 0; a < 8; a++)
            for (const bit of [1, 2, 4]) {
              if (a & bit) continue;
              const [f, g] = [field[n + corners[a]!]!, field[n + corners[a | bit]!]!];
              if (f < 0 === g < 0) continue;
              const t = f / (f - g);
              x += (a & 1) + (bit === 1 ? t : 0);
              y += ((a >> 1) & 1) + (bit === 2 ? t : 0);
              z += (a >> 2) + (bit === 4 ? t : 0);
              cuts++;
            }
          [x, y, z] = [x / cuts, y / cuts, z / cuts];
          own[n] = positions.length / 3;
          const { corner } = body;
          const at: Vec3 = [
            corner[0] + (i + x) * STEP,
            corner[1] + (j + y) * STEP,
            corner[2] + (k + z) * STEP,
          ];
          positions.push(...toPiece(body, at, height));
          if (part < 0) part = nearestPart(body, at, partsLeft);
          const moves = weigh(body, at, part, joints, has);
          bones.push(...moves.parts);
          weights.push(...moves.weights);
          const slope = (step: number) => field[n + step]! - field[n - step]!;
          const next = (step: number) => field[n + step * 2]! - field[n]!;
          const way = [
            slope(1) * (1 - x) + next(1) * x,
            slope(dy) * (1 - y) + next(dy) * y,
            slope(dz) * (1 - z) + next(dz) * z,
          ];
          const long = Math.max(Math.hypot(...way), 1e-9);
          normals.push(...way.map((one) => one / long));
          const [burnt, cloudy] = isWhole
            ? [0, 0]
            : [
                smooth(Math.min(1, between(char, i + x, j + y, k + z))),
                Math.min(1, between(haze, i + x, j + y, k + z)) * 0.8,
              ];
          for (const axis of [0, 1, 2] as const) {
            const pale = clean[axis]! + (hazed[axis]! - clean[axis]!) * cloudy;
            colors.push(pale + (CHAR[axis] - pale) * burnt);
          }
          // Lo quemado y lo muy golpeado no deja ver dentro.
          colors.push(clear + (1 - clear) * Math.max(burnt, cloudy * 0.45));
        }
  }

  // Una cara por cada arista de la rejilla que cruza la piel.
  const steps = [1, dy, dz] as const;
  for (const cell of active) {
    const [ci, cj, ck] = placeOf(body, cell);
    for (let k = ck * FINE; k < ck * FINE + FINE; k++)
      for (let j = cj * FINE; j < cj * FINE + FINE; j++)
        for (let i = ci * FINE; i < ci * FINE + FINE; i++) {
          const n = i + j * dy + k * dz;
          const isIn = field[n]! < 0;
          for (const axis of [0, 1, 2] as const) {
            if (isIn === field[n + steps[axis]]! < 0) continue;
            const [u, v] = [steps[((axis + 1) % 3) as 0], steps[((axis + 2) % 3) as 0]];
            const [a, b, c, d] = [own[n - u - v]!, own[n - v]!, own[n]!, own[n - u]!];
            if (a < 0 || b < 0 || c < 0 || d < 0) continue;
            if (isIn) index.push(a, b, c, a, c, d);
            else index.push(a, c, b, a, d, c);
          }
        }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(bones, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
  geometry.setIndex(index);
  return geometry;
}
