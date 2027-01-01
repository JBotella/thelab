import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  IcosahedronGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type TreeKind = 'pine' | 'oak' | 'poplar';

/** Siempre el mismo azar para el mismo sitio. */
const chance = (x: number, y: number, z: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

/** Con caras planas, y cada vértice del color que le toca por su altura. */
function paint(geometry: BufferGeometry, low: string, high: string): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute('uv');
  flat.computeVertexNormals();
  flat.computeBoundingBox();
  const { min, max } = flat.boundingBox!;
  const position = flat.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const [from, to, tone] = [new Color(low), new Color(high), new Color()];
  for (let i = 0; i < position.count; i++) {
    const share = (position.getY(i) - min.y) / Math.max(1e-6, max.y - min.y);
    tone.lerpColors(from, to, share).toArray(colors, i * 3);
  }
  flat.setAttribute('color', new BufferAttribute(colors, 3));
  return flat;
}

const trunk = (bottom: number, top: number, height: number, low: string, high: string) =>
  paint(
    new CylinderGeometry(top, bottom, height, 7, 1, true).translate(0, height / 2, 0),
    low,
    high,
  );

/** Falda de un pino: picos que caen, y por debajo, hacia dentro. */
function skirt(y: number, radius: number, tall: number, turn: number): BufferGeometry {
  const points = 18;
  const rim = Array.from({ length: points }, (_, i) => {
    const angle = turn + (i / points) * Math.PI * 2;
    const isTip = i % 2 === 0;
    const wobble = 0.92 + 0.16 * chance(i, y * 10, 1);
    const reach = radius * (isTip ? 1 : 0.72) * wobble;
    return new Vector3(
      Math.cos(angle) * reach,
      y - (isTip ? tall * 0.14 : 0),
      Math.sin(angle) * reach,
    );
  });
  const [top, under] = [new Vector3(0, y + tall, 0), new Vector3(0, y + tall * 0.18, 0)];
  const corners = rim.flatMap((one, i) => {
    const next = rim[(i + 1) % points]!;
    return [top, next, one, under, one, next];
  });
  const geometry = new BufferGeometry().setFromPoints(corners);
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(corners.length * 2), 2));
  return geometry;
}

/** Bola de hojas, con bultos. */
function clump([x, y, z]: readonly [number, number, number], wide: number, tall: number) {
  const ball = new IcosahedronGeometry(1, 1);
  const position = ball.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)];
    const round = (n: number) => Math.round(n * 100) / 100;
    const out = 0.86 + 0.28 * chance(round(px) + x, round(py) + y, round(pz) + z);
    // Por debajo, más plana.
    const flat = py < 0 ? 0.72 : 1;
    position.setXYZ(i, px * out * wide + x, py * out * tall * flat + y, pz * out * wide + z);
  }
  return ball;
}

/** Un árbol de 1 m de alto, con el pie en el origen. */
export function createTree(kind: TreeKind): BufferGeometry {
  const parts: BufferGeometry[] = [];
  if (kind === 'pine') {
    parts.push(trunk(0.032, 0.014, 0.5, '#5b4030', '#7a5a40'));
    for (const [i, [y, radius, tall]] of (
      [
        [0.14, 0.235, 0.34],
        [0.33, 0.19, 0.31],
        [0.51, 0.143, 0.27],
        [0.69, 0.092, 0.31],
      ] as const
    ).entries())
      parts.push(
        paint(
          skirt(y, radius, tall, i * 0.7),
          ['#2f5b3c', '#36663f', '#3e7244', '#477e49'][i]!,
          '#6fa35a',
        ),
      );
  } else if (kind === 'oak') {
    parts.push(trunk(0.05, 0.028, 0.5, '#5a4231', '#856447'));
    for (const [x, y, z, wide, tall] of [
      [0, 0.62, 0, 0.25, 0.24],
      [0.17, 0.5, 0.06, 0.17, 0.15],
      [-0.15, 0.53, 0.1, 0.18, 0.16],
      [-0.03, 0.51, -0.18, 0.17, 0.15],
      [0.05, 0.82, 0.02, 0.17, 0.17],
    ] as const)
      parts.push(paint(clump([x, y, z], wide, tall), '#3f6b38', '#9abf58'));
  } else {
    parts.push(trunk(0.026, 0.013, 0.45, '#cfc8b8', '#e9e4d8'));
    for (const [x, y, z, wide, tall] of [
      [0, 0.42, 0, 0.125, 0.2],
      [0.015, 0.62, 0.01, 0.13, 0.22],
      [-0.01, 0.82, 0, 0.085, 0.18],
    ] as const)
      parts.push(paint(clump([x, y, z], wide, tall), '#5f8a3c', '#c0d06a'));
  }
  const whole = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return whole;
}

/** Flor de 1 m de alto, blanca: cada una toma su color. El tallo se ve verde por ser oscuro. */
export function createFlower(): BufferGeometry {
  const [places, colors] = [[] as number[], [] as number[]];
  const [stalk, petal, heart] = [new Color('#6f9a3e'), new Color('#ffffff'), new Color('#f0b429')];
  const put = (x: number, y: number, z: number, tone: Color) => {
    places.push(x, y, z);
    colors.push(tone.r, tone.g, tone.b);
  };
  for (const [x, z] of [
    [0.03, 0],
    [0, 0.03],
  ] as const) {
    put(-x, 0, -z, stalk);
    put(x, 0, z, stalk);
    put(0, 1, 0, stalk);
  }
  const petals = 5;
  for (let i = 0; i < petals; i++) {
    const at = (share: number, reach: number, y: number, tone: Color) => {
      const angle = ((i + share) / petals) * Math.PI * 2;
      put(Math.cos(angle) * reach, y, Math.sin(angle) * reach, tone);
    };
    at(0.5, 0, 0.98, petal);
    at(0.92, 0.2, 1.04, petal);
    at(0.08, 0.2, 1.04, petal);
    at(0.08, 0.2, 1.04, petal);
    at(0.92, 0.2, 1.04, petal);
    at(0.5, 0.3, 1.06, petal);
    at(0, 0.08, 1.05, heart);
    at(0.5, 0, 1.09, heart);
    at(1, 0.08, 1.05, heart);
  }
  return facingUp(places, colors);
}

/** Mata de hierba de 1 m de alto: hojas que se abren y se curvan hacia fuera. */
export function createTuft(blades = 9): BufferGeometry {
  const [places, colors] = [[] as number[], [] as number[]];
  const [foot, middle, tip] = [new Color('#5f8a3c'), new Color('#7dab4c'), new Color('#aed067')];
  const put = (x: number, y: number, z: number, tone: Color) => {
    places.push(x, y, z);
    colors.push(tone.r, tone.g, tone.b);
  };
  const index: number[] = [];
  for (let i = 0; i < blades; i++) {
    const angle = i * 2.399963 + chance(i, 1, 2);
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    // Repartidas por su corro, no todas del mismo pie.
    const from = 0.75 * Math.sqrt((i + 0.3) / blades);
    const tall = 0.6 + 0.4 * chance(i, 5, 3);
    const lean = 0.2 + 0.35 * chance(i, 2, 9);
    const at = (out: number, aside: number, y: number, tone: Color) =>
      put(c * out - s * aside, y, s * out + c * aside, tone);
    const first = places.length / 3;
    at(from, -0.06, 0, foot);
    at(from, 0.06, 0, foot);
    at(from + lean * 0.35, 0.045, tall * 0.55, middle);
    at(from + lean * 0.35, -0.045, tall * 0.55, middle);
    at(from + lean, 0, tall, tip);
    // Dos tramos: el de abajo, un trapecio; el de arriba, la punta.
    for (const corner of [0, 1, 2, 0, 2, 3, 3, 2, 4]) index.push(first + corner);
  }
  const geometry = facingUp(places, colors);
  geometry.setIndex(index);
  return geometry;
}

function facingUp(places: readonly number[], colors: readonly number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  // Todas miran arriba: reciben la luz como el suelo, y no se ve dónde acaba uno y empieza otro.
  const up = new Float32Array(places.length);
  for (let i = 1; i < up.length; i += 3) up[i] = 1;
  geometry.setAttribute('normal', new BufferAttribute(up, 3));
  return geometry;
}
