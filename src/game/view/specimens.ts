import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  type BufferAttribute,
  type BufferGeometry,
  type Material,
} from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { buildGeometry } from '@/engine/rendering/geometry';
import { CRUSHABLES, type Crushable } from '@/systems/materials/crushing';
import type { PlacedPiece } from '@/systems/materials/crushLaws';

/** Lo que se aplasta, tal como se dibuja: su base está en y = 0. */
export interface Specimen {
  readonly group: Group;
  /** Lo deja a esa parte de bajada. */
  readonly squash: (strain: number) => void;
  readonly dispose: () => void;
}
type Warp = (x: number, y: number, z: number, strain: number) => [number, number, number];

/** Un número de 0 a 1 que depende solo del sitio: la chapa se arruga siempre igual. */
const noise = (x: number, y: number, z: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

/** Entre placas que agarran sus caras, se hincha por la mitad sin perder volumen. */
const barrel =
  (height: number, most: number, keeps = 1): Warp =>
  (x, y, z, e) => {
    const bulge = most * Math.min(1, e * 1.6);
    const mean = 1 + (4 * bulge) / 3 + (8 * bulge ** 2) / 15;
    const wide = Math.sqrt((1 / (1 - e)) ** keeps / mean);
    const u = (2 * y) / height - 1;
    const by = wide * (1 + bulge * (1 - u * u));
    return [x * by, y * (1 - e), z * by];
  };

/** La madera se pliega por bandas, y casi no ensancha. */
const folds =
  (height: number): Warp =>
  (x, y, z, e) => {
    const u = y / height;
    const shear = Math.sin(u * Math.PI * 3) * Math.min(0.03, e * 0.08) * Math.sin(u * Math.PI);
    const by = 1 + 0.25 * e * Math.sin(u * Math.PI);
    return [x * by + shear, y * (1 - e), z * by + shear * 0.6];
  };

const CAR = { height: 1.42, belt: 0.9, long: 4.2, wide: 1.72 } as const;
/** Primero se hunde el techo sobre las puertas; después, todo lo demás. */
const carWarp: Warp = (x, y, z, e) => {
  const { height, belt } = CAR;
  const top = height * (1 - e);
  const flat = 0.05;
  const roof = Math.max(flat, top - belt);
  const body = Math.min(1, (top - flat) / belt);
  const up = y <= belt ? y * body : belt * body + ((y - belt) * roof) / (height - belt);
  const isRoof = y > belt;
  const gone = isRoof ? 1 - roof / (height - belt) : 1 - body;
  const wrinkle = gone * (noise(x, y, z) - 0.5) * 0.16;
  const out = 1 + gone * (isRoof ? 0.1 : 0.14);
  return [x * out + wrinkle, Math.max(0.01, up), z * (1 + gone * 0.04) + wrinkle * 0.8];
};

const paint = (color: string, roughness: number, metalness = 0) =>
  new MeshStandardMaterial({ color, roughness, metalness });

function carParts(): Mesh[] {
  const { long, wide, belt, height } = CAR;
  const half = long / 2;
  // De lado: el morro, hacia +X del dibujo.
  const side = (points: readonly (readonly [number, number])[], depth: number) => {
    const outline = new Shape();
    points.forEach(([x, y], i) => (i === 0 ? outline.moveTo(x, y) : outline.lineTo(x, y)));
    const solid = new ExtrudeGeometry(outline, {
      depth,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.03,
      bevelSegments: 2,
    });
    solid.translate(0, 0, -depth / 2);
    return solid;
  };
  const arch = (at: number): [number, number][] =>
    Array.from({ length: 9 }, (_, i) => {
      const angle = Math.PI - (i * Math.PI) / 8;
      return [at + 0.36 * Math.cos(angle), 0.3 + 0.36 * Math.sin(angle)];
    });
  const [rear, front] = [-1.28, 1.32];
  const shell = side(
    [
      [-half + 0.05, 0.28],
      ...arch(rear),
      ...arch(front),
      [half - 0.05, 0.26],
      [half, 0.56],
      [half - 0.14, 0.72],
      [0.95, belt],
      [-half + 0.25, belt + 0.02],
      [-half, 0.78],
    ],
    wide - 0.06,
  );
  const cabin = side(
    [
      [-1.55, belt],
      [1.02, belt],
      [0.42, height - 0.07],
      [0.3, height - 0.035],
      [-1, height - 0.035],
      [-1.14, height - 0.08],
    ],
    wide - 0.34,
  );
  const red = paint('#c2272d', 0.35, 0.35);
  const glass = new MeshStandardMaterial({
    ...{ color: '#16222a', roughness: 0.08, metalness: 0.4, name: 'glass' },
  });
  const panes = [-1, 1].map((way) => {
    const pane = side(
      [
        [-1.3, belt + 0.05],
        [0.82, belt + 0.05],
        [0.34, height - 0.12],
        [-1, height - 0.12],
      ],
      0.01,
    );
    pane.translate(0, 0, way * ((wide - 0.34) / 2 + 0.03));
    return new Mesh(pane, glass);
  });
  const slope = new BoxGeometry(0.66, 0.02, wide - 0.5);
  slope.rotateZ(-0.68);
  slope.translate(0.75, 1.13, 0);
  const wheels = [rear, front].flatMap((at) =>
    [-1, 1].flatMap((way) => {
      const tyre = new CylinderGeometry(0.31, 0.31, 0.2, 28, 4);
      tyre.rotateX(Math.PI / 2);
      tyre.translate(at, 0.31, way * (wide / 2 - 0.12));
      const rim = new CylinderGeometry(0.19, 0.19, 0.21, 20, 2);
      rim.rotateX(Math.PI / 2);
      rim.translate(at, 0.31, way * (wide / 2 - 0.12));
      return [new Mesh(tyre, paint('#1b1e20', 0.9)), new Mesh(rim, paint('#b9c1c5', 0.3, 0.7))];
    }),
  );
  const light = (x: number, color: string) =>
    [-1, 1].map((way) => {
      const lamp = new BoxGeometry(0.06, 0.12, 0.34);
      lamp.translate(x, 0.66, way * (wide / 2 - 0.26));
      return new Mesh(lamp, paint(color, 0.2));
    });
  const parts = [
    new Mesh(shell, red),
    new Mesh(cabin, red),
    ...panes,
    new Mesh(slope, glass),
    ...wheels,
    ...light(half - 0.03, '#fff6d8'),
    ...light(-half + 0.02, '#8f1418'),
  ];
  // A lo largo de la prensa.
  for (const { geometry } of parts) geometry.rotateY(-Math.PI / 2);
  return parts;
}

/** Algo con huecos se arruga como una lata: cada parte, hacia un lado. */
const crumples =
  (height: number, wide: number): Warp =>
  (x, y, z, e) => {
    const fold = Math.sin((y / height) * Math.PI * 7 + noise(x, 0, z)) * 0.5;
    const by = 0.1 * e * wide;
    const loose = (k: number) => by * (fold + noise(x + k, y, z) - 0.5);
    const out = 1 + 0.12 * e;
    return [x * out + loose(0), y * (1 - e), z * out + loose(7)];
  };

/** Una pieza del laboratorio, con sus propias formas y materiales. */
export function buildOwn(
  one: Crushable,
  pieces: readonly PlacedPiece[],
  materialOf: (id: string) => Material,
): Specimen {
  const { height, wide = 1 } = one;
  const warps = {
    ductile: barrel(height, 0.16),
    rubber: barrel(height, 0.3),
    brittle: barrel(height, 0.03, 0.04),
    cellular: crumples(height, wide),
    structure: crumples(height, wide),
  };
  const warp = pieces.length === 1 && one.kind === 'cellular' ? barrel(height, 0.03, 0.04) : null;
  const size = Math.max(height, wide);
  const meshes = pieces.map(({ materialId, shapes }) => {
    const whole = buildGeometry(shapes);
    const mesh = new Mesh(fine(whole, size * 0.06), materialOf(materialId));
    whole.dispose();
    return mesh;
  });
  return squashable(meshes, warp ?? warps[one.kind], []);
}

/** La misma geometría con los triángulos pequeños, para que se pueda doblar. */
const fine = (whole: BufferGeometry, most: number) =>
  new TessellateModifier(most, 6).modify(whole.index ? whole.toNonIndexed() : whole);

/** Hace la pieza número `kind`. `materialOf`: los materiales del laboratorio, que se comparten. */
export function buildSpecimen(
  kind: number,
  materialOf: (id: 'steel' | 'aluminium' | 'concrete' | 'wood' | 'rubber' | 'foam') => Material,
): Specimen {
  const { is, height, area } = CRUSHABLES[kind]!;
  const own: Material[] = [];
  const round = Math.sqrt(area / Math.PI);
  const wide = Math.sqrt(area);
  const standing = (geometry: BufferGeometry) => geometry.translate(0, height / 2, 0);
  let parts: Mesh[];
  let warp: Warp;
  if (is === 'car') {
    parts = carParts();
    own.push(...parts.map(({ material }) => material as Material));
    warp = carWarp;
  } else if (is === 'melon') {
    const rind = paint('#2f6b2c', 0.45);
    own.push(rind);
    const melon = standing(new SphereGeometry(height / 2, 40, 24));
    parts = [new Mesh(melon, rind)];
    warp = barrel(height, 0.1);
  } else if (is === 'steel' || is === 'aluminium' || is === 'rubber') {
    parts = [
      new Mesh(standing(new CylinderGeometry(round, round, height, 56, 20)), materialOf(is)),
    ];
    warp = barrel(height, is === 'rubber' ? 0.3 : 0.2);
  } else {
    const id = is as 'concrete' | 'wood' | 'foam';
    const block = standing(new BoxGeometry(wide, height, wide, 8, 24, 8));
    parts = [new Mesh(block, materialOf(id))];
    warp = is === 'wood' ? folds(height) : barrel(height, 0.03, 0.04);
  }
  if (is === 'car')
    for (const mesh of parts) {
      const whole = mesh.geometry;
      mesh.geometry = fine(whole, 0.14);
      whole.dispose();
    }
  return squashable(parts, warp, own);
}

/** Unas mallas que se aplastan moviendo sus vértices. `own`: los materiales que son solo suyos. */
function squashable(parts: readonly Mesh[], warp: Warp, own: readonly Material[]): Specimen {
  const group = new Group();
  const shown = parts.map((mesh) => {
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    const rest = Float32Array.from(mesh.geometry.getAttribute('position').array);
    return { mesh, rest };
  });
  let last = 0;
  return {
    group,
    squash: (strain) => {
      if (strain === last) return;
      last = strain;
      for (const { mesh, rest } of shown) {
        const { geometry, material } = mesh;
        // Las lunas saltan en cuanto cede el techo.
        mesh.visible = !(strain > 0.06 && (material as Material).name === 'glass');
        if (!mesh.visible) continue;
        const position = geometry.getAttribute('position') as BufferAttribute;
        for (let i = 0; i < rest.length; i += 3)
          (position.array as Float32Array).set(
            warp(rest[i]!, rest[i + 1]!, rest[i + 2]!, strain),
            i,
          );
        position.needsUpdate = true;
        geometry.computeVertexNormals();
      }
    },
    dispose: () => {
      for (const { mesh } of shown) mesh.geometry.dispose();
      for (const material of own) material.dispose();
    },
  };
}
