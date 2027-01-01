// @ts-expect-error: el proyecto no lleva los tipos de Node.
import { readFileSync } from 'node:fs';
import { Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { lookOf, PIECES, SLOTS, type BodyKind } from '@/entities/appearance';
import { Figure } from './Figure';
import { gaitAt, SITTING } from './posture';
import { wardrobeOf, type Wardrobe } from './wardrobe';

const BODIES: readonly BodyKind[] = ['hombre', 'mujer'];
const wardrobes = new Map<BodyKind, Wardrobe>();
const heightOf = (figure: Figure, bone: string) => {
  figure.object.updateWorldMatrix(true, true);
  return figure.object.getObjectByName(bone)!.getWorldPosition(new Vector3());
};

beforeAll(async () => {
  for (const body of BODIES) {
    const { buffer, byteOffset, length } = readFileSync(`public/personajes/${body}.glb`);
    const data = buffer.slice(byteOffset, byteOffset + length) as ArrayBuffer;
    wardrobes.set(body, wardrobeOf(body, await new GLTFLoader().parseAsync(data, '')));
  }
});

describe.each(BODIES)('personaje: %s', (body) => {
  it('tiene todas las piezas que se ofrecen, suavizadas y sin huecos', () => {
    const { partsOf, bones } = wardrobes.get(body)!;
    for (const slot of SLOTS)
      for (const piece of Object.keys(PIECES[body][slot]))
        for (const { geometry } of partsOf(slot, { ...lookOf({ body }).pieces, [slot]: piece })) {
          const [at, normal, joint, weight] = ['position', 'normal', 'skinIndex', 'skinWeight'].map(
            (name) => geometry.getAttribute(name),
          );
          expect(at!.array.every(Number.isFinite)).toBe(true);
          for (let i = 0; i < at!.count; i += 7) {
            expect(new Vector3().fromBufferAttribute(normal!, i).length()).toBeCloseTo(1, 3);
            const share = [0, 1, 2, 3].reduce((sum, k) => sum + weight!.getComponent(i, k), 0);
            expect(share).toBeCloseTo(1, 3);
            expect(joint!.getX(i)).toBeLessThan(bones.length);
          }
        }
  });

  it('calvo no lleva pelo encima, rapado lo lleva pegado, y las cejas siguen', () => {
    const { partsOf } = wardrobes.get(body)!;
    const topOf = (piece: string, material: RegExp) =>
      Math.max(
        0,
        ...partsOf('head', { ...lookOf({ body }).pieces, head: piece })
          .filter((part) => material.test(part.material))
          .map(({ geometry }) => {
            const at = geometry.getAttribute('position');
            return Math.max(...[...geometry.getIndex()!.array].map((i) => at.getY(i)));
          }),
      );
    const hair = /^(Hair|Eyebrows|Stubble)/;
    expect(topOf('Bald', hair)).toBeGreaterThan(1.7);
    expect(topOf('Bald', hair)).toBeLessThan(1.73);
    expect(topOf('Bald', /^Skin/)).toBeGreaterThan(1.81);
    expect(topOf('Shaved', /^Stubble/)).toBeGreaterThan(1.81);
    expect(topOf('Shaved', /^Stubble/)).toBeLessThan(1.84);
    if (body === 'mujer') return;
    expect(topOf('BaldBeard', /^Hair/)).toBeGreaterThan(1.6);
    expect(topOf('BaldBeard', /^Hair/)).toBeLessThan(1.72);
  });

  it('anda alternando los pies, y mira hacia −Z', () => {
    const figure = new Figure(wardrobes.get(body)!);
    const { stride } = gaitAt(1.5);
    const apart = [0, 0.5].map((cycle) => {
      figure.pose(0.016, cycle, 1.5);
      return heightOf(figure, 'FootL').z - heightOf(figure, 'FootR').z;
    });
    expect(apart[0]).toBeLessThan(-stride / 3);
    expect(apart[1]).toBeGreaterThan(stride / 3);
  });

  it('sentado, los muslos van hacia delante y los pies con ellos; al levantarse, como antes', () => {
    const figure = new Figure(wardrobes.get(body)!);
    figure.pose(0, 0, 0);
    const [hip, foot, knee] = ['UpperLegL', 'FootL', 'LowerLegL'].map((one) =>
      heightOf(figure, one),
    );
    for (let i = 0; i < 5; i++) figure.pose(0, 0, 0, SITTING);
    const bent = heightOf(figure, 'LowerLegL');
    expect(bent.z).toBeLessThan(hip!.z - 0.3);
    expect(bent.y).toBeGreaterThan(knee!.y + 0.25);
    const shin = foot!.distanceTo(knee!);
    expect(heightOf(figure, 'FootL').distanceTo(bent)).toBeCloseTo(shin, 3);
    figure.pose(0, 0, 0);
    expect(heightOf(figure, 'FootL').distanceTo(foot!)).toBeLessThan(1e-4);
  });

  it('se viste, se cambia sin dejar nada de lo anterior y se tiñe', () => {
    const figure = new Figure(wardrobes.get(body)!);
    const meshes = () => {
      const found: Mesh[] = [];
      figure.object.traverse((object) => object instanceof Mesh && found.push(object));
      return found;
    };
    const plain = lookOf({ body });
    figure.dress(plain);
    const { length } = meshes();
    figure.dress({ ...plain, glasses: true, colors: { skin: '#123456' } });
    expect(meshes().length).toBeGreaterThan(length);
    const colors = meshes().map(({ material }) => (material as { color?: unknown }).color);
    expect(
      colors.some(
        (color) => String((color as { getHexString(): string }).getHexString()) === '123456',
      ),
    ).toBe(true);
    figure.dress(plain);
    expect(meshes()).toHaveLength(length);
  });
});
