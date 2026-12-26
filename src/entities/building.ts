import { IDENTITY, quatFromEuler, type Vec3 } from '@/core/math';
import type { PlacedShape, Shape } from '@/core/shapes';
import { length } from './params';
import type { Interior, Port, Terminal } from './types';

// Formas, bornes y parámetros que se repiten en muchas piezas.

export const placed = (shape: Shape, position: Vec3, rotation = IDENTITY): PlacedShape => ({
  shape,
  position,
  rotation,
});
export const box = (width: number, height: number, depth: number, position: Vec3) =>
  placed({ kind: 'box', width, height, depth }, position);
export const cylinder = (radius: number, height: number, position: Vec3, rotation = IDENTITY) =>
  placed({ kind: 'cylinder', radius, height }, position, rotation);

/** Recipiente cilíndrico abierto por arriba, centrado en el origen. */
export const openVessel = (radius: number, height: number, wall: number) => [
  placed({ kind: 'tube', radius, innerRadius: radius - wall, height }, [0, 0, 0]),
  cylinder(radius - wall, wall, [0, (wall - height) / 2, 0]),
];
export const openCylinder = (radius: number, height: number, wall: number): Interior => ({
  bottom: height / -2 + wall,
  profile: [
    [radius - wall, 0],
    [radius - wall, height - wall],
  ],
});

export const ALONG_X = quatFromEuler(0, 0, Math.PI / 2);
export const ALONG_Z = quatFromEuler(Math.PI / 2, 0, 0);

export const polarity = (plus: Vec3, minus: Vec3, size: number, prefix = '', name = ''): Port => [
  { id: `${prefix}+`, name: `${name}+`, position: plus, size },
  { id: `${prefix}-`, name: `${name}−`, position: minus, size },
];
/** Da igual por cuál de los dos entre la corriente. */
export const neutral = (first: Vec3, second: Vec3, size: number): Port => [
  { id: 'a', name: 'A', position: first, size },
  { id: 'b', name: 'B', position: second, size },
];

/** Los mismos bornes, con los cables saliendo por delante de la pieza. */
export const forwards = <T extends readonly Terminal[]>(port: T): T =>
  port.map((end) => ({ ...end, direction: [0, 0, 1] })) as unknown as T;
/** Los mismos bornes, con los cables saliendo por detrás. */
export const backwards = <T extends readonly Terminal[]>(port: T): T =>
  port.map((end) => ({ ...end, direction: [0, 0, -1] })) as unknown as T;
/** Los mismos bornes, con cada cable saliendo hacia su lado. */
export const sideways = <T extends readonly Terminal[]>(port: T): T =>
  port.map((end) => ({ ...end, direction: [Math.sign(end.position[0]), 0, 0] })) as unknown as T;

export const width = (value: number) => length('width', 'Ancho', value, [0]);
export const height = (value: number) => length('height', 'Alto', value, [1]);
export const depth = (value: number) => length('depth', 'Fondo', value, [2]);

/** Mando giratorio en la cara delantera, con un saliente que indica su posición. */
export const dial = (radius: number, position: Vec3) => ({
  shapes: [
    cylinder(radius, radius * 0.6, [0, 0, 0], ALONG_Z),
    box(radius * 0.22, radius * 0.9, radius * 0.4, [0, radius * 0.5, radius * 0.3]),
  ],
  pivot: position,
  axis: [0, 0, -1] as Vec3,
  from: -2.3,
  to: 2.3,
});

export const terminal = (id: string, name: string, position: Vec3, size: number): Terminal => ({
  id,
  name,
  position,
  size,
});
