import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { createCable, threadCable } from './cableGeometry';

it('la cara visible del tubo es la de fuera', () => {
  const geometry = createCable();
  threadCable(
    geometry,
    [
      [0, 0, 0],
      [0.5, 0.2, 0.1],
      [1, 0, 0.4],
    ],
    0.02,
  );
  const [position, normal] = [geometry.getAttribute('position'), geometry.getAttribute('normal')];
  const index = geometry.getIndex()!;
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) =>
      new Vector3().fromBufferAttribute(position, index.getX(i + k)),
    ) as [Vector3, Vector3, Vector3];
    const facing = b.sub(a).cross(c.sub(a));
    const outward = new Vector3().fromBufferAttribute(normal, index.getX(i));
    expect(facing.dot(outward)).toBeGreaterThan(0);
  }
});
