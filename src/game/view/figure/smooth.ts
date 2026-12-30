import { BufferAttribute, BufferGeometry, Vector3 } from 'three';

/** Lo que se redondea: 0, nada; 1, hasta tocar la superficie que piden las normales. */
const ROUNDING = 0.65;
/** Coseno del ángulo a partir del que una arista se ve viva, como el borde de una solapa. */
const CREASE = Math.cos((55 * Math.PI) / 180);
/** Coseno desde el que dos normales son la misma. */
const SAME = 0.9999;

interface Point {
  readonly at: Vector3;
  /** Hueso y peso. */
  readonly bones: ReadonlyMap<number, number>;
}
type Triangle = readonly [number, number, number];
interface Face {
  readonly corners: Triangle;
  /** Perpendicular, tan larga como el doble de su área. */
  readonly normal: Vector3;
}

const addBones = (into: Map<number, number>, from: ReadonlyMap<number, number>, share: number) => {
  for (const [bone, weight] of from) into.set(bone, (into.get(bone) ?? 0) + weight * share);
};

/**
 * Suaviza una figura de pocas caras: parte cada triángulo en cuatro, redondea su contorno y reparte
 * la luz entre caras vecinas, salvo en las aristas vivas. Se dan juntas todas las partes que se
 * tocan, para que no se abran por las costuras.
 */
export function smoothSkins(parts: readonly BufferGeometry[]): BufferGeometry[] {
  const points: Point[] = [];
  const known = new Map<string, number>();
  const coarse = parts.map((geometry): Triangle[] => {
    const at = geometry.getAttribute('position');
    const joints = geometry.getAttribute('skinIndex');
    const weights = geometry.getAttribute('skinWeight');
    const ids = Array.from({ length: at.count }, (_, i) => {
      const key = [at.getX(i), at.getY(i), at.getZ(i)].map((n) => Math.round(n * 1e5)).join();
      let id = known.get(key);
      if (id === undefined) {
        id = points.length;
        known.set(key, id);
        const bones = new Map<number, number>();
        for (let k = 0; k < 4; k++)
          if (weights.getComponent(i, k) > 0)
            addBones(bones, new Map([[joints.getComponent(i, k), 1]]), weights.getComponent(i, k));
        points.push({ at: new Vector3().fromBufferAttribute(at, i), bones });
      }
      return id;
    });
    const index = geometry.getIndex()!;
    return Array.from({ length: index.count / 3 }, (_, i) => {
      const corner = (k: number) => ids[index.getX(i * 3 + k)]!;
      return [corner(0), corner(1), corner(2)] as const;
    });
  });

  const side = new Vector3();
  const faceOf = (corners: Triangle): Face => {
    const [a, b, c] = corners.map((id) => points[id]!.at) as [Vector3, Vector3, Vector3];
    return { corners, normal: new Vector3().subVectors(b, a).cross(side.subVectors(c, a)) };
  };
  const normals = points.map(() => new Vector3());
  for (const { corners, normal } of coarse.flat().map(faceOf))
    for (const id of corners) normals[id]!.add(normal);
  for (const normal of normals) normal.normalize();

  /** A medio camino, y hacia fuera lo que pide la curva de sus dos extremos. */
  const middles = new Map<number, number>();
  const count = points.length;
  const between = (a: number, b: number): number => {
    const key = Math.min(a, b) * count + Math.max(a, b);
    let id = middles.get(key);
    if (id === undefined) {
      const at = points[a]!.at.clone().add(points[b]!.at).multiplyScalar(0.5);
      const pull = new Vector3();
      const bones = new Map<number, number>();
      for (const end of [a, b]) {
        pull.addScaledVector(
          normals[end]!,
          -side.subVectors(at, points[end]!.at).dot(normals[end]!),
        );
        addBones(bones, points[end]!.bones, 0.5);
      }
      id = points.length;
      middles.set(key, id);
      points.push({ at: at.addScaledVector(pull, ROUNDING / 2), bones });
    }
    return id;
  };
  const fine = coarse.map((triangles) =>
    triangles
      .flatMap(([a, b, c]): Triangle[] => {
        const [ab, bc, ca] = [between(a, b), between(b, c), between(c, a)];
        return [
          [a, ab, ca],
          [ab, b, bc],
          [ca, bc, c],
          [ab, bc, ca],
        ];
      })
      .map(faceOf)
      .filter(({ normal }) => normal.lengthSq() > 0),
  );
  const around = points.map((): Vector3[] => []);
  for (const { corners, normal } of fine.flat()) for (const id of corners) around[id]!.push(normal);
  return fine.map((faces) => build(faces, points, around));
}

function build(
  faces: readonly Face[],
  points: readonly Point[],
  around: readonly (readonly Vector3[])[],
): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const skinIndex: number[] = [];
  const skinWeight: number[] = [];
  const index: number[] = [];
  /** De cada punto, sus vértices: uno por cada lado de una arista viva. */
  const made = new Map<number, { soft: Vector3; vertex: number }[]>();
  const soft = new Vector3();
  for (const { corners, normal: face } of faces) {
    const size = face.length();
    for (const id of corners) {
      soft.set(0, 0, 0);
      for (const other of around[id]!)
        if (other.dot(face) > CREASE * other.length() * size) soft.add(other);
      soft.normalize();
      const vertices = made.get(id) ?? [];
      let vertex = vertices.find((one) => one.soft.dot(soft) > SAME)?.vertex;
      if (vertex === undefined) {
        const { at, bones } = points[id]!;
        vertex = position.length / 3;
        vertices.push({ soft: soft.clone(), vertex });
        made.set(id, vertices);
        position.push(at.x, at.y, at.z);
        normal.push(soft.x, soft.y, soft.z);
        const four = [...bones].sort(([, p], [, q]) => q - p).slice(0, 4);
        const total = four.reduce((sum, [, weight]) => sum + weight, 0);
        for (let k = 0; k < 4; k++) {
          skinIndex.push(four[k]?.[0] ?? 0);
          skinWeight.push((four[k]?.[1] ?? 0) / total);
        }
      }
      index.push(vertex);
    }
  }
  return skinned(position, normal, skinIndex, skinWeight, index);
}

export function skinned(
  position: readonly number[],
  normal: readonly number[],
  skinIndex: readonly number[],
  skinWeight: readonly number[],
  index: readonly number[],
): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(skinIndex), 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(new Float32Array(skinWeight), 4));
  geometry.setIndex([...index]);
  return geometry;
}
