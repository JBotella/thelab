import { expect, it } from 'vitest';
import { MAX_ZOOM, zoomAfter, zoomedFov } from './zoom';

const turn = (zoom: number, deltaY: number, times: number) =>
  Array.from({ length: times }).reduce<number>(
    (now) => zoomAfter(now, { deltaY, deltaMode: 0 }),
    zoom,
  );

it('la rueda acerca y aleja sin pasarse, y vuelve justo a la vista normal', () => {
  expect(turn(1, -100, 1)).toBeCloseTo(1.2);
  expect(turn(1, -100, 50)).toBe(MAX_ZOOM);
  expect(turn(turn(1, -100, 5), 100, 5)).toBe(1);
  expect(turn(1, 100, 3)).toBe(1);
  expect(zoomAfter(1, { deltaY: -3, deltaMode: 1 })).toBeGreaterThan(1.15);
});

it('a 2 aumentos todo mide el doble en pantalla', () => {
  expect(zoomedFov(72, 1)).toBeCloseTo(72);
  const size = (fov: number) => 1 / Math.tan((fov * Math.PI) / 360);
  expect(size(zoomedFov(72, 2)) / size(72)).toBeCloseTo(2);
});
