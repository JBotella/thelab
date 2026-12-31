import { BufferAttribute, type BufferGeometry, type Mesh, Quaternion, Vector3 } from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';

/** Lo que tiene que cambiar, de 0 a 1, para volver a dar forma. */
const STEP = 0.012;
/** Veces que cada punto se reparte con los de al lado para redondear las aristas. */
const ROUNDS = 3;

interface Soft {
  /** La que tenía la pieza, que se le devuelve. */
  readonly original: BufferGeometry;
  readonly geometry: BufferGeometry;
  readonly rest: Float32Array;
  readonly hard: Float32Array;
  /** Vértices que están en el mismo sitio: comparten hacia dónde miran al redondearse. */
  readonly twins: Uint32Array;
  readonly points: number;
  shown: number;
  readonly turned: Quaternion;
}
const softened = new WeakMap<Mesh, Soft>();
const [point, turn] = [new Vector3(), new Quaternion()];
const [a, b, c, ab, ac, face] = [
  new Vector3(),
  new Vector3(),
  new Vector3(),
  new Vector3(),
  new Vector3(),
  new Vector3(),
];
const corners = [new Vector3(), new Vector3(), new Vector3()];

function soften(mesh: Mesh): Soft {
  const original = mesh.geometry;
  original.computeBoundingBox();
  const size = original.boundingBox!.getSize(point);
  const longest = Math.max(size.x, size.y, size.z);
  // Una caja tiene ocho esquinas y no se puede redondear: se parte en triángulos pequeños.
  const plain = original.clone();
  for (const name of Object.keys(plain.attributes))
    if (!['position', 'normal', 'uv'].includes(name)) plain.deleteAttribute(name);
  const geometry = new TessellateModifier(longest / 15, 7).modify(plain);
  const rest = Float32Array.from(geometry.getAttribute('position').array);
  const known = new Map<string, number>();
  const twins = new Uint32Array(rest.length / 3);
  for (let i = 0; i < twins.length; i++) {
    const key = [0, 1, 2].map((k) => Math.round((rest[i * 3 + k]! / longest) * 4096)).join();
    const at = known.get(key) ?? known.size;
    known.set(key, at);
    twins[i] = at;
  }
  const hard = Float32Array.from(geometry.getAttribute('normal').array);
  return {
    original,
    geometry,
    rest,
    hard,
    twins,
    points: known.size,
    shown: -1,
    turned: new Quaternion(),
  };
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Da a una pieza la forma que toma al fundirse: se redondea, se hunde por arriba y se desparrama
 * por abajo. `melted`: de 0 a 1. `sinks`: 1, un metal, que se cae; 0, hielo, que solo se redondea.
 */
export function slump(mesh: Mesh, melted: number, sinks: number): void {
  let soft = softened.get(mesh);
  if (!soft || mesh.geometry !== soft.geometry) {
    soft?.geometry.dispose();
    soft = soften(mesh);
    softened.set(mesh, soft);
    mesh.geometry = soft.geometry;
  }
  const isStill = soft.turned.angleTo(mesh.quaternion) < 0.03;
  if (Math.abs(melted - soft.shown) < STEP && isStill) return;
  soft.shown = melted;
  soft.turned.copy(mesh.quaternion);

  const { rest, hard, twins, points, geometry } = soft;
  const position = geometry.getAttribute('position') as BufferAttribute;
  const array = position.array as Float32Array;
  // Lo que cae, cae hacia abajo de verdad, esté la pieza girada como esté.
  const [min, max] = [new Vector3(1e9, 1e9, 1e9), new Vector3(-1e9, -1e9, -1e9)];
  for (let i = 0; i < rest.length; i += 3) {
    point.fromArray(rest, i).applyQuaternion(mesh.quaternion);
    point.toArray(array, i);
    min.min(point);
    max.max(point);
  }
  const [wide, tall, deep] = [max.x - min.x, max.y - min.y, max.z - min.z].map((n) =>
    Math.max(n, 1e-5),
  ) as [number, number, number];
  const [cx, cz] = [(min.x + max.x) / 2, (min.z + max.z) / 2];
  const round = Math.sqrt((wide * deep) / Math.PI);
  const bend = smooth(Math.min(1, melted * 1.15));
  turn.copy(mesh.quaternion).invert();
  for (let i = 0; i < rest.length; i += 3) {
    // Al deshacer el giro, un punto del borde puede quedar un pelo fuera.
    const y = Math.min(1, Math.max(0, (array[i + 1]! - min.y) / tall));
    let [x, z] = [array[i]! - cx, array[i + 2]! - cz];
    // De la caja que la contiene, a un círculo de la misma planta.
    const edge = Math.max(Math.abs(x) / (wide / 2), Math.abs(z) / (deep / 2));
    const away = Math.hypot(x, z);
    if (away > 1e-6) {
      const circled = 1 + ((edge * round) / away - 1) * bend * 0.8;
      x *= circled;
      z *= circled;
    }
    // Las esquinas de arriba bajan, y por debajo se abre.
    const cap = y * (1 - bend * (0.3 + 0.12 * sinks) * edge ** 2.5);
    const falls = 1 - bend * 0.62 * sinks;
    const angle = Math.atan2(z, x);
    const lumps =
      1 + bend * 0.07 * (Math.sin(angle * 2 + y * 2) + 0.5 * Math.sin(angle * 3 - y * 3 + 1.7));
    const opens =
      (1 + bend * sinks * (0.62 * (1 - y) ** 2.2 + 0.12)) *
      (1 - bend * (1 - sinks) * 0.12 * (2 * y - 1) ** 2) *
      lumps;
    const lifts =
      1 + bend * sinks * 0.06 * Math.sin(x * (9 / round) + 1) * Math.cos(z * (8 / round));
    point.set(x * opens + cx, min.y + cap * falls * lifts * tall, z * opens + cz);
    point.applyQuaternion(turn).toArray(array, i);
  }
  position.needsUpdate = true;

  // Hacia dónde mira cada punto: al principio, como la pieza; redondeada, según sus vecinos.
  const sums = new Float32Array(points * 3);
  for (let i = 0; i < rest.length; i += 9) {
    a.fromArray(array, i);
    b.fromArray(array, i + 3);
    c.fromArray(array, i + 6);
    corners[0]!.copy(a);
    corners[1]!.copy(b);
    corners[2]!.copy(c);
    face.subVectors(b, a).cross(ac.subVectors(c, a)).normalize();
    for (let k = 0; k < 3; k++) {
      // Cada triángulo cuenta por el ángulo con el que llega: por su área, las aristas salen dentadas.
      ab.subVectors(corners[(k + 1) % 3]!, corners[k]!);
      const wide = ab.angleTo(ac.subVectors(corners[(k + 2) % 3]!, corners[k]!));
      const twin = twins[i / 3 + k]! * 3;
      sums[twin]! += face.x * wide;
      sums[twin + 1]! += face.y * wide;
      sums[twin + 2]! += face.z * wide;
    }
  }
  // Cada punto se reparte con sus vecinos: la arista deja de ser una línea y se ve redonda.
  let bent = sums;
  for (let pass = 0; pass < ROUNDS; pass++) {
    const next = new Float32Array(points * 3);
    for (let i = 0; i < points; i++)
      a.fromArray(bent, i * 3)
        .normalize()
        .toArray(bent, i * 3);
    for (let i = 0; i < twins.length; i += 3) {
      const three = [twins[i]! * 3, twins[i + 1]! * 3, twins[i + 2]! * 3];
      for (let k = 0; k < 3; k++) {
        const sum = three.reduce((total, at) => total + bent[at + k]!, 0);
        for (const at of three) next[at + k]! += sum;
      }
    }
    bent = next;
  }
  const normal = geometry.getAttribute('normal') as BufferAttribute;
  const softness = Math.min(1, melted * 6);
  for (let i = 0; i < rest.length; i += 3) {
    a.fromArray(bent, twins[i / 3]! * 3).normalize();
    b.fromArray(hard, i);
    b.lerp(a, softness).normalize();
    b.toArray(normal.array as Float32Array, i);
  }
  normal.needsUpdate = true;
  geometry.computeBoundingSphere();
}

/** Le devuelve su forma, si se la había quitado. */
export function harden(mesh: Mesh): void {
  const soft = softened.get(mesh);
  if (!soft) return;
  softened.delete(mesh);
  if (mesh.geometry === soft.geometry) mesh.geometry = soft.original;
  soft.geometry.dispose();
}
