import { Vector3, type BufferGeometry, type Color } from 'three';
import type { BodyKind } from '@/entities/appearance';
import type { Part } from './wardrobe';

/** Pelo de un par de milímetros: deja ver la piel de debajo. */
export const STUBBLE = 'Stubble';

type Box = { readonly low: number; readonly high: number };

/** El mismo número para los vértices que están en el mismo sitio. */
function idsOf(geometry: BufferGeometry): number[] {
  const at = geometry.getAttribute('position');
  const known = new Map<string, number>();
  return Array.from({ length: at.count }, (_, i) => {
    const key = [at.getX(i), at.getY(i), at.getZ(i)].map((n) => Math.round(n * 1e4)).join();
    if (!known.has(key)) known.set(key, known.size);
    return known.get(key)!;
  });
}

/** Se queda con los trozos sueltos de una malla que cumplen algo, por lo alto que están. */
function pick(geometry: BufferGeometry, keeps: (box: Box) => boolean): BufferGeometry {
  const at = geometry.getAttribute('position');
  const index = [...geometry.getIndex()!.array];
  const ids = idsOf(geometry);
  const parent = Array.from(ids, (_, i) => i);
  const rootOf = (id: number): number => {
    let root = id;
    while (parent[root] !== root) root = parent[root]!;
    return root;
  };
  for (let i = 0; i < index.length; i += 3) {
    parent[rootOf(ids[index[i]!]!)] = rootOf(ids[index[i + 1]!]!);
    parent[rootOf(ids[index[i + 1]!]!)] = rootOf(ids[index[i + 2]!]!);
  }
  const boxes = new Map<number, { low: number; high: number }>();
  for (const vertex of index) {
    const root = rootOf(ids[vertex]!);
    const box = boxes.get(root) ?? { low: Infinity, high: -Infinity };
    box.low = Math.min(box.low, at.getY(vertex));
    box.high = Math.max(box.high, at.getY(vertex));
    boxes.set(root, box);
  }
  const picked = geometry.clone();
  picked.setIndex(index.filter((_, i) => keeps(boxes.get(rootOf(ids[index[i - (i % 3)]!]!))!)));
  return picked;
}

/** Más o menos el centro del cráneo, en el modelo en reposo. */
const SKULL = new Vector3(0, 1.71, 0.05);
/** Veces su grosor a las que un punto aún es del canto. */
const SEAM = 1.6;
/** Quita a un casquete de pelo su grosor: todo menos su borde, que ya toca la piel, se hunde eso. */
function flatten(geometry: BufferGeometry): BufferGeometry {
  const flat = geometry.clone();
  const at = flat.getAttribute('position').clone();
  flat.setAttribute('position', at);
  const index = [...flat.getIndex()!.array];
  const ids = idsOf(geometry);
  // Las aristas de una sola cara son el borde.
  const open = new Map<string, readonly [number, number]>();
  for (let i = 0; i < index.length; i++) {
    const [a, b] = [ids[index[i]!]!, ids[index[i % 3 === 2 ? i - 2 : i + 1]!]!];
    const key = a < b ? `${a} ${b}` : `${b} ${a}`;
    if (!open.delete(key)) open.set(key, [a, b]);
  }
  const rim = new Set([...open.values()].flat());
  const points = ids.map((_, i) => new Vector3().fromBufferAttribute(at, i));
  const edge = points.filter((_, i) => rim.has(ids[i]!));
  /** m del punto del pelo más cercano a cada uno del borde. */
  const gaps = edge
    .map((one) =>
      points.reduce(
        (least, point, i) => (rim.has(ids[i]!) ? least : Math.min(least, point.distanceTo(one))),
        Infinity,
      ),
    )
    .sort((a, b) => a - b);
  const thick = gaps[Math.floor(gaps.length / 2)]!;
  points.forEach((point, i) => {
    if (rim.has(ids[i]!)) return;
    const closest = edge.reduce((best, one) =>
      one.distanceTo(point) < best.distanceTo(point) ? one : best,
    );
    // La franja que hacía de canto se cierra sobre el borde.
    if (closest.distanceTo(point) < thick * SEAM) {
      at.setXYZ(i, closest.x, closest.y, closest.z);
      return;
    }
    const long = point.distanceTo(SKULL);
    point
      .sub(SKULL)
      .multiplyScalar((long - thick) / long)
      .add(SKULL);
    at.setXYZ(i, point.x, point.y, point.z);
  });
  const spot = idsOf(flat);
  flat.setIndex(
    index.filter((_, i) => {
      const [a, b, c] = [0, 1, 2].map((k) => spot[index[i - (i % 3) + k]!]!);
      return a !== b && b !== c && c !== a;
    }),
  );
  return flat;
}

/** m: la barba y el bigote no pasan de ahí, y el pelo sí. */
const BEARD_TOP = 1.7;
const isBeard = ({ high }: Box) => high < BEARD_TOP;
/** La piel de la cabeza que tapaba un sombrero llega más arriba que las cejas. */
const isScalp = ({ high }: Box) => high > 1.75;
const isBrow = (box: Box) => !isScalp(box);

/** Cabezas que el modelo no trae: salen de las que sí. */
export function shornHead(
  body: BodyKind,
  piece: string,
  headOf: (piece: string) => readonly Part[],
): readonly Part[] | null {
  const isBald = piece === 'Bald' || piece === 'BaldBeard';
  if (!isBald && piece !== 'Shaved' && piece !== 'ShavedBeard') return null;
  /** La parte que lleva a la vez las cejas y lo de arriba. */
  const split = (parts: readonly Part[], material: string, color: Color): Part[] =>
    parts.flatMap((part) =>
      part.material !== material
        ? [part]
        : [
            { ...part, geometry: pick(part.geometry, isBrow) },
            {
              ...part,
              geometry: pick(part.geometry, isScalp),
              ...(isBald ? { material: 'Skin', color } : { material: STUBBLE, roughness: 0.95 }),
            },
          ],
    );
  if (body === 'mujer') {
    const head = headOf('Adventurer');
    const skin = head.find(({ material }) => material === 'Skin')!;
    return split(head, 'Hair_Brown', skin.color).map((part) =>
      part.material === STUBBLE || (part.material === 'Skin' && part !== skin)
        ? { ...part, geometry: flatten(part.geometry) }
        : part,
    );
  }
  const bearded = headOf('Adventurer');
  const beard = bearded
    .filter(({ material }) => material === 'Hair')
    .map((part) => ({ ...part, geometry: pick(part.geometry, isBeard) }));
  const hat = headOf('Farmer').filter(({ material }) =>
    ['Skin', 'Eyebrows', 'Eye'].includes(material),
  );
  const head = isBald
    ? bearded.filter(({ material }) => material !== 'Hair')
    : split(hat, 'Eyebrows', bearded[0]!.color);
  return piece.endsWith('Beard') ? [...head, ...beard] : head;
}
