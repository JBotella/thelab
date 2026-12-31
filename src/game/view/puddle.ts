import { BufferGeometry, Float32BufferAttribute } from 'three';

const SIDES = 56;
/** Contorno del borde, del centro de arriba al del fondo: parte del radio y del alto. */
const EDGE = [
  [0, 1],
  [0.35, 1.01],
  [0.68, 1],
  [0.86, 0.96],
  [0.95, 0.82],
  [0.99, 0.6],
  [1, 0.34],
  [0.985, 0.1],
  [0.96, 0],
  [0, 0],
] as const;

/** Un charco: de borde redondo y contorno irregular, centrado como el disco al que sustituye. */
export function createPuddle(radius: number, height: number, seed: number): BufferGeometry {
  const phase = seed * 6.2832;
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (const [out, up] of EDGE)
    for (let i = 0; i <= SIDES; i++) {
      const angle = (i / SIDES) * Math.PI * 2;
      const uneven =
        1 +
        0.075 * Math.sin(angle * 2 + phase) +
        0.05 * Math.sin(angle * 3 - phase * 2) +
        0.03 * Math.sin(angle * 7 + phase * 3);
      const reach = radius * out * (1 + (uneven - 1) * out);
      const [x, z] = [Math.sin(angle) * reach, Math.cos(angle) * reach];
      // El mismo volumen que el disco: el borde redondeado se come algo.
      positions.push(x, (up * 1.08 - 0.5) * height, z);
      uvs.push(x / radius / 2 + 0.5, z / radius / 2 + 0.5);
    }
  for (let ring = 0; ring < EDGE.length - 1; ring++)
    for (let i = 0; i < SIDES; i++) {
      const a = ring * (SIDES + 1) + i;
      const b = a + SIDES + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
