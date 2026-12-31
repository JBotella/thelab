import { BufferGeometry, Float32BufferAttribute, Uint16BufferAttribute, Vector3 } from 'three';
import { add, scale as scaled, type Vec3 } from '@/core/math';
import { nearestPart, toPiece, type Figure } from '@/systems/ballistics/figure';
import type { Track } from '@/systems/ballistics/gel';

const SIDES = 12;
/** m de radio con los que se ve una herida, por fina que sea. */
const THINNEST = 0.0045;
const [way, across, up, at] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

/**
 * Los canales que han abierto unas balas, en el sistema de su pieza. `share`: 0, los que quedan; 1,
 * abiertos del todo, como al pasar la bala.
 */
export function createTracks(
  body: Figure,
  height: number,
  parts: readonly number[],
  tracks: readonly Track[],
  share = 0,
): BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  const bones: number[] = [];
  const wide = ({ radius, burst }: Track) =>
    Math.max(THINNEST, radius) + Math.max(0, burst - radius) * share;
  tracks.forEach((track, n) => {
    const [from, to] = [toPiece(body, track.from, height), toPiece(body, track.to, height)];
    way.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
    across.set(0, 1, 0);
    if (Math.abs(way.y) > 0.9) across.set(1, 0, 0);
    across.cross(way).normalize();
    up.crossVectors(way, across);
    // Cada tramo empalma con el siguiente de la misma bala.
    const next = tracks[n + 1];
    const goesOn =
      next !== undefined &&
      !next.enters &&
      next.from.every((n, i) => Math.abs(n - track.to[i]!) < 1e-6);
    const scale = height / 1.75;
    const start = wide(track) * scale;
    const end = goesOn ? wide(next) * scale : track.leaves ? start * 1.25 : start * 0.3;
    // Asoma un pelo por la piel, para que se vea el agujero.
    const out = 0.0025;
    const ring = (point: Vec3, radius: number, shift: number) => {
      const first = positions.length / 3;
      for (let i = 0; i < SIDES; i++) {
        const turn = (i / SIDES) * Math.PI * 2;
        const uneven = radius * (1 + 0.12 * Math.sin(i * 2.4 + n));
        at.set(...point)
          .addScaledVector(way, shift)
          .addScaledVector(across, Math.cos(turn) * uneven)
          .addScaledVector(up, Math.sin(turn) * uneven);
        positions.push(at.x, at.y, at.z);
      }
      return first;
    };
    const cap = (first: number, point: Vec3, shift: number, flips: boolean) => {
      const center = positions.length / 3;
      at.set(...point).addScaledVector(way, shift);
      positions.push(at.x, at.y, at.z);
      for (let i = 0; i < SIDES; i++) {
        const [a, b] = [first + i, first + ((i + 1) % SIDES)];
        index.push(center, ...(flips ? [b, a] : [a, b]));
      }
    };
    const [a, b] = [track.enters ? -out : 0, track.leaves ? out : 0];
    const [first, last] = [ring(from, start, a), ring(to, end, b)];
    for (let i = 0; i < SIDES; i++) {
      const j = (i + 1) % SIDES;
      index.push(first + i, first + j, last + j, first + i, last + j, last + i);
    }
    if (track.enters) cap(first, from, a, true);
    if (!goesOn) cap(last, to, b, false);
    // Va con la parte del cuerpo que cruza.
    const part = nearestPart(body, scaled(add(track.from, track.to), 0.5), parts);
    while (bones.length < (positions.length / 3) * 4) bones.push(part, 0, 0, 0);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(bones, 4));
  geometry.setAttribute(
    'skinWeight',
    new Float32BufferAttribute(
      bones.map((_, i) => (i % 4 === 0 ? 1 : 0)),
      4,
    ),
  );
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
