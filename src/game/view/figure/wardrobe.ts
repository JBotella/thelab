import {
  type AnimationClip,
  type Bone,
  BufferGeometry,
  Color,
  type Matrix4,
  MeshStandardMaterial,
  type Object3D,
  SkinnedMesh,
  Vector3,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { COAT, COAT_BASE, SLOTS, type BodyKind, type Look, type Slot } from '@/entities/appearance';
import { shornHead } from './heads';
import { skinned, smoothSkins } from './smooth';

/** Una tela, piel o pelo de una pieza. */
export interface Part {
  readonly geometry: BufferGeometry;
  readonly material: string;
  readonly color: Color;
  readonly metalness: number;
  readonly roughness: number;
}

/** Un cuerpo con todo lo que se puede poner. */
export interface Wardrobe {
  readonly body: BodyKind;
  /** Esqueleto en reposo, sin nada puesto. */
  readonly root: Object3D;
  readonly bones: readonly string[];
  readonly inverses: readonly Matrix4[];
  readonly clips: readonly AnimationClip[];
  /** Lo que se pone en un sitio; la bata se corta a la medida de lo que tapa. */
  readonly partsOf: (slot: Slot, pieces: Look['pieces']) => readonly Part[];
}

const COAT_COLOR = new Color('#eef1f0');
const TIE_COLOR = new Color('#0e7376');
/** m del suelo a los que acaba la bata: por encima de la rodilla. */
const COAT_HEM = 0.6;
const AROUND = 48;
const DOWN = 8;

const smoothstep = (from: number, to: number, x: number) => {
  const t = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

/** m que se separa la bata de lo que tapa: arriba, y lo que se añade hasta abajo. */
const EASE = [0.01, 0.034] as const;
/** m que tiene que sobresalir algo de la cintura para que la bata se abra ya desde ahí. */
const BULGE = 0.03;
/** Pantalones que en el modelo no traen lo que tapan sus botas; las piernas son las de la falda. */
const CROPPED: Readonly<Record<BodyKind, readonly string[]>> = {
  hombre: [],
  mujer: ['Adventurer', 'Punk', 'SciFi'],
};
const BARE_LEGS = 'Formal';
/** Botas que ya tapan esa parte de la pierna. */
const TALL_BOOTS: readonly string[] = ['Adventurer', 'Punk', 'SciFi'];

/** Lo que queda por debajo de esa altura. */
function below(geometry: BufferGeometry, height: number): BufferGeometry {
  const at = geometry.getAttribute('position');
  const old = [...geometry.getIndex()!.array];
  const kept = old.filter((_, i) => {
    const first = i - (i % 3);
    return [0, 1, 2].some((k) => at.getY(old[first + k]!) < height);
  });
  const cut = geometry.clone();
  cut.setIndex(kept);
  return cut;
}

/**
 * Faldón que sale del borde de la chaqueta, abierto por delante, por fuera de lo que se lleve debajo,
 * y que sigue a las dos piernas.
 */
function skirtOf(
  jacket: BufferGeometry,
  under: readonly BufferGeometry[],
  bones: readonly string[],
): BufferGeometry {
  const pointsOf = (geometry: BufferGeometry) => {
    const at = geometry.getAttribute('position');
    return Array.from({ length: at.count }, (_, i) => new Vector3().fromBufferAttribute(at, i));
  };
  const cloth = pointsOf(jacket);
  const edge = Math.min(...cloth.map(({ y }) => y));
  const top = edge + 0.05;
  const rim = cloth.filter(({ y }) => y < edge + 0.07);
  const middle = rim.reduce((sum, { z }) => sum + z, 0) / rim.length;
  const [hips, left, right] = ['Hips', 'UpperLegL', 'UpperLegR'].map((name) =>
    bones.indexOf(name),
  ) as [number, number, number];

  /** Desde un borde de la abertura, por la espalda, hasta el otro. */
  const angleAt = (row: number, i: number) => {
    const gap = 0.03 + (0.13 * row) / DOWN;
    return gap + (i / AROUND) * (Math.PI * 2 - gap * 2);
  };
  const columnOf = ({ x, z }: Vector3) => {
    const angle = Math.atan2(x, z - middle);
    return ((angle < 0 ? angle + Math.PI * 2 : angle) / (Math.PI * 2)) * AROUND;
  };
  // Primero, sin nada debajo: el borde de la chaqueta, cada vez más ancho.
  const hem = new Array<number>(AROUND + 1).fill(0);
  for (const point of rim) {
    const column = Math.round(columnOf(point));
    for (let step = -2; step <= 2; step++) {
      const i = (column + step + AROUND) % AROUND;
      hem[i] = Math.max(hem[i]!, Math.hypot(point.x, point.z - middle) + 0.003);
    }
  }
  hem[AROUND] = hem[0]!;
  const radii = Array.from({ length: DOWN + 1 }, (_, row) =>
    hem.map((radius) => radius + 0.045 * Math.sqrt(row / DOWN) + (0.02 * row) / DOWN),
  );
  const tall = (top - COAT_HEM) / DOWN;
  for (const point of under.flatMap(pointsOf)) {
    const row = (top - point.y) / tall;
    if (row < -0.5 || row > DOWN + 1) continue;
    const column = columnOf(point);
    const reach = Math.hypot(point.x, point.z - middle) + EASE[0] + (EASE[1] * row) / DOWN;
    for (let r = Math.max(0, Math.floor(row)); r <= Math.min(DOWN, Math.ceil(row)); r++)
      for (let i = Math.max(0, Math.floor(column) - 1); i <= Math.min(AROUND, column + 2); i++)
        if (r > 0 || reach > hem[i]! + BULGE) radii[r]![i] = Math.max(radii[r]![i]!, reach);
  }
  // La tela cae: no vuelve a meterse por debajo de lo que sobresale, ni hace esquinas.
  for (let row = 1; row <= DOWN; row++)
    radii[row] = radii[row]!.map((radius, i) => Math.max(radius, radii[row - 1]![i]!));
  const smooth = radii.map((ring) =>
    ring.map((radius, i) => {
      const near = [-2, -1, 1, 2].map((step) => ring[Math.min(Math.max(i + step, 0), AROUND)]!);
      return Math.max(radius, (radius + near.reduce((sum, one) => sum + one, 0)) / 5);
    }),
  );

  const position: number[] = [];
  const joints: number[] = [];
  const weights: number[] = [];
  const index: number[] = [];
  for (let row = 0; row <= DOWN; row++) {
    const t = row / DOWN;
    for (let i = 0; i <= AROUND; i++) {
      const angle = angleAt(row, i);
      const radius = smooth[row]![i]!;
      const [x, z] = [Math.sin(angle) * radius, Math.cos(angle) * radius];
      position.push(x, top - tall * row, middle + z);
      const legs = 0.95 * smoothstep(-0.05, 0.4, t);
      // Por delante son dos paños sueltos; por detrás, uno solo que se reparte entre las piernas.
      const blend = z > 0 ? 0.03 : 0.09;
      const share = smoothstep(-blend, blend, x);
      joints.push(hips, left, right, 0);
      weights.push(1 - legs, legs * share, legs * (1 - share), 0);
      if (row === DOWN || i === AROUND) continue;
      const a = row * (AROUND + 1) + i;
      const b = a + AROUND + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const made = skinned(
    position,
    new Array<number>(position.length).fill(0),
    joints,
    weights,
    index,
  );
  made.computeVertexNormals();
  return made;
}

const isSkin = ({ material }: Part) => material.startsWith('Skin');

/** La tela que más se ve de una pieza: es la que cambia de color. */
export const clothOf = (parts: readonly Part[]) =>
  parts
    .filter((part) => !isSkin(part))
    .reduce((most, part) =>
      part.geometry.getIndex()!.count > most.geometry.getIndex()!.count ? part : most,
    ).material;

export function wardrobeOf(body: BodyKind, { scene, animations }: GLTF): Wardrobe {
  const raw = new Map<string, Part[]>();
  const meshes: SkinnedMesh[] = [];
  scene.traverse((object) => {
    if (object instanceof SkinnedMesh) meshes.push(object);
  });
  const { bones, boneInverses } = meshes[0]!.skeleton;
  const names = (bones as Bone[]).map(({ name }) => name);
  for (const mesh of meshes) {
    const slot = SLOTS.find((one) => mesh.name.startsWith(`${one}_`))!;
    // «top_Suit», o «top_Suit_2» si la pieza tiene varias telas.
    const piece = mesh.name.split('_')[1]!;
    const { name, color, metalness, roughness } = mesh.material as MeshStandardMaterial;
    const key = `${slot}_${piece}`;
    const parts = raw.get(key) ?? [];
    parts.push({
      geometry: mesh.geometry as BufferGeometry,
      material: name,
      color,
      metalness,
      roughness,
    });
    raw.set(key, parts);
  }
  const root = scene.children.find((child) => child.getObjectByName('Hips'))!;
  root.removeFromParent();

  const ready = new Map<string, readonly Part[]>();
  const partsOf = (slot: Slot, piece: string): readonly Part[] => {
    const key = `${slot}_${piece}`;
    let parts = ready.get(key);
    if (!parts) {
      const coarse =
        raw.get(key) ??
        (slot === 'head' ? shornHead(body, piece, (one) => raw.get(`head_${one}`)!) : null);
      if (!coarse) throw new Error(`El modelo ${body} no tiene ${key}`);
      const smooth = smoothSkins(coarse.map(({ geometry }) => geometry));
      parts = coarse.map((part, i) => ({ ...part, geometry: smooth[i]! }));
      ready.set(key, parts);
    }
    return parts;
  };
  const coatOver = (legs: string): readonly Part[] => {
    const key = `${COAT}_${legs}`;
    let parts = ready.get(key);
    if (!parts) {
      const suit = partsOf('top', COAT_BASE);
      const cloth = clothOf(suit);
      const under = partsOf('legs', legs).map(({ geometry }) => geometry);
      parts = suit.flatMap((part): Part[] => {
        if (part.material === 'Tie') return [{ ...part, color: TIE_COLOR }];
        if (part.material !== cloth) return [part];
        const coat = { ...part, color: COAT_COLOR, roughness: 0.9 };
        return [coat, { ...coat, geometry: skirtOf(part.geometry, under, names) }];
      });
      ready.set(key, parts);
    }
    return parts;
  };
  const legsOf = (piece: string): readonly Part[] => {
    const parts = partsOf('legs', piece);
    if (!CROPPED[body].includes(piece)) return parts;
    const key = `bare_${piece}`;
    let whole = ready.get(key);
    if (!whole) {
      const lowest = parts.map(({ geometry }) => {
        geometry.computeBoundingBox();
        return geometry.boundingBox!.min.y;
      });
      const skin = partsOf('legs', BARE_LEGS).filter(isSkin);
      const height = Math.min(...lowest) + 0.02;
      whole = [
        ...parts,
        ...skin.map((part) => ({ ...part, geometry: below(part.geometry, height) })),
      ];
      ready.set(key, whole);
    }
    return whole;
  };
  const wornAs = (slot: Slot, pieces: Look['pieces']) => {
    if (slot === 'legs' && !TALL_BOOTS.includes(pieces.feet)) return legsOf(pieces.legs);
    return slot === 'top' && pieces.top === COAT
      ? coatOver(pieces.legs)
      : partsOf(slot, pieces[slot]);
  };
  return { body, root, bones: names, inverses: boneInverses, clips: animations, partsOf: wornAs };
}

const loading = new Map<BodyKind, Promise<Wardrobe>>();
/** Se descarga una vez; si falla, se vuelve a intentar la próxima. */
export function loadWardrobe(body: BodyKind): Promise<Wardrobe> {
  let found = loading.get(body);
  if (!found) {
    found = new GLTFLoader()
      .loadAsync(`./personajes/${body}.glb`)
      .then((model) => wardrobeOf(body, model));
    found.catch(() => loading.delete(body));
    loading.set(body, found);
  }
  return found;
}
