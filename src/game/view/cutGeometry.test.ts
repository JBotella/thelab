import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { bite, cellVolume, leftIn, wholeKerf } from '@/systems/thermal/kerf';
import { createCut } from './cutGeometry';

it.each<Vec3>([
  [0.2, 0.005, 0.1],
  [0.005, 0.2, 0.1],
  [0.1, 0.2, 0.005],
  [0.2, 0.1, 0.005],
  [0.1, 0.005, 0.2],
])('cortada, es una malla cerrada que mira hacia fuera: %s × %s × %s', (...size) => {
  const kerf = wholeKerf(size);
  bite(kerf, [0.02, 0.02, 0.02], 0.02, 1000);
  const position = createCut(kerf).getAttribute('position');
  const normal = createCut(kerf).getAttribute('normal');
  let volume = 0;
  const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < position.count; i += 3) {
    [a, b, c].forEach((corner, k) => corner.fromBufferAttribute(position, i + k));
    volume += a.dot(b.clone().cross(c)) / 6;
    const turned = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    expect(turned.dot(n.fromBufferAttribute(normal, i))).toBeCloseTo(1, 3);
  }
  // Solo si está cerrada y hacia fuera encierra justo el metal que queda.
  expect(volume).toBeCloseTo(cellVolume(kerf) * leftIn(kerf), 7);
});
