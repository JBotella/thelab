import { describe, expect, it } from 'vitest';
import { Vector3, type BufferGeometry } from 'three';
import { figureMass, GEL_DENSITY } from '@/systems/ballistics/figure';
import { Gel } from '@/systems/ballistics/gel';
import { createGel } from './gelMesh';

/** m³ que encierra: solo sale bien si está cerrada y mira hacia fuera. */
function volumeOf(geometry: BufferGeometry): number {
  const at = geometry.getAttribute('position');
  const index = geometry.getIndex()!;
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  let sum = 0;
  for (let i = 0; i < index.count; i += 3) {
    [a, b, c].forEach((one, n) => one.fromBufferAttribute(at, index.getX(i + n)));
    sum += a.dot(b.cross(c)) / 6;
  }
  return sum;
}

describe('la piel del maniquí', () => {
  it.each([0, 1])('encierra el gel que pesa, en la postura %i', (posture) => {
    const volume = volumeOf(createGel(new Gel(1.75, posture)));
    expect((volume * GEL_DENSITY) / figureMass(posture, 1.75)).toBeGreaterThan(0.93);
    expect((volume * GEL_DENSITY) / figureMass(posture, 1.75)).toBeLessThan(1.07);
  });

  it('pierde lo que le quita una explosión, sin puntos imposibles', () => {
    const gel = new Gel(1.75);
    const before = volumeOf(createGel(gel));
    gel.blast([0.3, 1.3, 0], (metres) => 200 / metres ** 3);
    const geometry = createGel(gel);
    expect([...geometry.getAttribute('position').array].every(Number.isFinite)).toBe(true);
    const lost = 1 - volumeOf(geometry) / before;
    expect(lost).toBeGreaterThan(0.01);
    expect(Math.abs(lost - (1 - gel.share))).toBeLessThan(0.05);
  });
});
