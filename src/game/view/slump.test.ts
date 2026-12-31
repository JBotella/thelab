import { BoxGeometry, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { harden, slump } from './slump';

const boxOf = (mesh: Mesh) => {
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox!;
};
const cube = () => new Mesh(new BoxGeometry(0.1, 0.1, 0.1));

describe('una pieza que se funde', () => {
  it('se hunde y se ensancha sin despegarse de donde está apoyada', () => {
    const mesh = cube();
    slump(mesh, 0.9, 1);
    const { min, max } = boxOf(mesh);
    expect(min.y).toBeCloseTo(-0.05, 3);
    expect(max.y - min.y).toBeLessThan(0.06);
    expect(max.x - min.x).toBeGreaterThan(0.11);
  });

  it('cae hacia abajo aunque esté tumbada', () => {
    const mesh = cube();
    mesh.rotation.z = Math.PI / 2;
    slump(mesh, 0.9, 1);
    const { min, max } = boxOf(mesh);
    expect(max.x - min.x).toBeLessThan(0.06);
    expect(max.y - min.y).toBeGreaterThan(0.11);
  });

  it('girada de cualquier manera, no le sale ningún punto imposible', () => {
    for (let turn = 0; turn < 40; turn++) {
      const mesh = cube();
      mesh.rotation.set(turn * 0.7, turn * 1.3, turn * 2.1);
      slump(mesh, 0.5, 1);
      expect([...mesh.geometry.getAttribute('position').array].every(Number.isFinite)).toBe(true);
    }
  });

  it('el hielo solo se redondea, y al volver a ser sólida recupera su forma', () => {
    const mesh = cube();
    const { geometry } = mesh;
    slump(mesh, 1, 0);
    const { min, max } = boxOf(mesh);
    expect(max.y - min.y).toBeGreaterThan(0.07);
    expect([...mesh.geometry.getAttribute('normal').array].every(Number.isFinite)).toBe(true);
    harden(mesh);
    expect(mesh.geometry).toBe(geometry);
  });
});
