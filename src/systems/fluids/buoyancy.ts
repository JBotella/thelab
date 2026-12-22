import {
  add,
  compose,
  cross,
  invert,
  multiply,
  rotate,
  scale,
  subtract,
  toLocal,
  type Quat,
  type Transform,
  type Vec3,
} from '@/core/math';
import { boundsOf, volumeOf } from '@/core/geometry';
import { faceAt } from '@/core/lens';
import { convexParts, isInside, turnedVolume, type Outline, type Point2 } from '@/core/outline';
import type { PlacedShape, Shape } from '@/core/shapes';
import { profileHeight, profileVolume, radiusAt, tubeRings, type ShellRing } from '@/core/shell';
import { interiorOf, isWithinWalls } from '@/entities/interior';
import { getEntityShapes } from '@/entities/registry';
import type { EntityId, EntityRecord, Interior } from '@/entities/types';
import { WATER } from './devices';

/** Trozo de un cuerpo, para saber cuánto de él está bajo el agua. En el sistema del cuerpo. */
interface Cell {
  readonly center: Vec3;
  readonly rotation: Quat;
  /** Medias medidas, en su propio sistema. */
  readonly half: Vec3;
  /** m³ de agua que aparta cuando está del todo sumergido. */
  readonly volume: number;
}

/** Hueco abierto por arriba que aparta agua mientras no se inunde: el casco de un barco. */
interface Hollow {
  readonly entity: EntityRecord;
  readonly offset: Transform;
  readonly interior: Interior;
  /** Puntos de su borde, en el sistema del cuerpo. */
  readonly rim: readonly Vec3[];
  /** m² de su boca y m³ que caben. */
  readonly opening: number;
  readonly capacity: number;
}

/** Todo lo que hace falta de un cuerpo para saber si flota. */
export interface Hull {
  readonly cells: readonly Cell[];
  readonly hollows: readonly Hollow[];
  /** m desde el origen del cuerpo hasta su punto más lejano. */
  readonly reach: number;
}

/** Agua quieta en la que algo puede flotar. */
export interface Basin {
  readonly id: EntityId;
  readonly pose: Transform;
  readonly interior: Interior;
  /** m de agua sobre su fondo. */
  readonly depth: number;
}

/** Parte de un cuerpo que está bajo el agua. */
export interface Submersion {
  /** m³ de agua apartada. */
  readonly volume: number;
  readonly center: Vec3;
  /** m² de cuerpo en la superficie: cuánto más empuja el agua por cada metro que se hunda. */
  readonly waterline: number;
}

/** Trozos por lado en los que se divide una forma maciza; menos si la pieza tiene muchas. */
const FINE = 5;
const COARSE = 3;
const MANY = 4;
/** Trozos de una pared redonda, alrededor y a lo alto. */
const AROUND = 12;
const RIM_POINTS = 8;

const inShape = (shape: Shape, [x, y, z]: Vec3): boolean => {
  switch (shape.kind) {
    case 'sphere':
      return Math.hypot(x, y, z) <= shape.radius;
    case 'cylinder':
      return Math.hypot(x, z) <= shape.radius;
    case 'gear':
      return true;
    case 'cone':
      return Math.hypot(x, z) <= shape.radius * (0.5 - y / shape.height);
    case 'wedge':
      return y / shape.height + 0.5 <= 0.5 - z / shape.depth;
    case 'prism':
      return Math.sqrt(3) * Math.abs(x) + z <= shape.side / Math.sqrt(3);
    case 'extrusion':
      return isInside([x, z], shape.outline);
    case 'lens':
      return Math.hypot(x, z) <= shape.radius && Math.abs(y) <= faceAt(shape, Math.hypot(x, z));
    default:
      return true;
  }
};

function ringCells(rings: readonly ShellRing[]): Omit<Cell, 'rotation'>[] {
  return rings.slice(1).flatMap((top, i) => {
    const low = rings[i]!;
    const [inner, outer] = [(low.inner + top.inner) / 2, (low.outer + top.outer) / 2];
    const height = top.y - low.y;
    const [radius, wall] = [(inner + outer) / 2, outer - inner];
    const layers = Math.max(1, Math.min(4, Math.round(height / radius)));
    return Array.from({ length: AROUND * layers }, (_, k) => {
      const angle = ((k % AROUND) / AROUND) * 2 * Math.PI;
      const y = low.y + ((Math.floor(k / AROUND) + 0.5) / layers) * height;
      return {
        center: [Math.cos(angle) * radius, y, Math.sin(angle) * radius] as Vec3,
        half: [wall / 2, height / layers / 2, wall / 2] as Vec3,
        volume: (Math.PI * (outer ** 2 - inner ** 2) * height) / AROUND / layers,
      };
    });
  });
}

/** Anillos de un trozo de contorno torneado. */
function turnedCells(outline: Outline): Omit<Cell, 'rotation'>[] {
  const [radii, heights] = [outline.map(([r]) => r), outline.map(([, y]) => y)];
  const [near, low] = [Math.min(...radii), Math.min(...heights)];
  const [wide, tall] = [
    (Math.max(...radii) - near) / COARSE,
    (Math.max(...heights) - low) / COARSE,
  ];
  const spots = Array.from({ length: COARSE ** 2 }, (_, i): Point2 => [
    near + ((i % COARSE) + 0.5) * wide,
    low + (Math.floor(i / COARSE) + 0.5) * tall,
  ]);
  const inside = spots.filter((spot) => isInside(spot, outline));
  const rings = inside.length > 0 ? inside : [spots[Math.floor(spots.length / 2)]!];
  // Los de fuera dan una vuelta más larga.
  const share = turnedVolume(outline) / rings.reduce((sum, [r]) => sum + r, 0) / AROUND;
  return rings.flatMap(([r, y]) =>
    Array.from({ length: AROUND }, (_, k) => {
      const angle = (k / AROUND) * 2 * Math.PI;
      return {
        center: [Math.cos(angle) * r, y, Math.sin(angle) * r] as Vec3,
        half: [wide / 2, tall / 2, wide / 2] as Vec3,
        volume: share * r,
      };
    }),
  );
}

function solidCells(shape: Shape, per: number): Omit<Cell, 'rotation'>[] {
  const { min, max } = boundsOf([{ shape, position: [0, 0, 0], rotation: [0, 0, 0, 1] }]);
  const size = subtract(max, min);
  const half = scale(size, 0.5 / per);
  const found: Vec3[] = [];
  for (let i = 0; i < per ** 3; i++) {
    const at = [i % per, Math.floor(i / per) % per, Math.floor(i / per ** 2)];
    const center = at.map((n, axis) => min[axis as 0] + ((n + 0.5) / per) * size[axis as 0]);
    if (inShape(shape, center as unknown as Vec3)) found.push(center as unknown as Vec3);
  }
  // En un trozo muy estrecho y en diagonal puede no caer ninguno.
  if (found.length === 0) found.push(scale(add(min, max), 0.5));
  // El total es siempre el volumen exacto, aunque la cuadrícula no siga las curvas.
  const volume = volumeOf(shape) / found.length;
  return found.map((center) => ({ center, half, volume }));
}

function cellsOf(placed: readonly PlacedShape[], offset: Transform): Cell[] {
  const per = placed.length > MANY ? COARSE : FINE;
  return placed.flatMap((one) => {
    const { shape } = one;
    const pose = compose(offset, one);
    const cells =
      shape.kind === 'tube' || shape.kind === 'shell'
        ? ringCells(shape.kind === 'tube' ? tubeRings(shape) : shape.rings)
        : shape.kind === 'extrusion'
          ? convexParts(shape.outline, shape.holes).flatMap((outline) =>
              solidCells({ ...shape, outline, holes: [] }, COARSE),
            )
          : shape.kind === 'revolution'
            ? convexParts(shape.outline).flatMap(turnedCells)
            : solidCells(shape, per);
    return cells.map((cell) => ({
      ...cell,
      center: add(pose.position, rotate(pose.rotation, cell.center)),
      rotation: pose.rotation,
    }));
  });
}

const isWithin = (interior: Interior, point: Vec3) =>
  isWithinWalls(interior, point) &&
  point[1] >= interior.bottom &&
  point[1] <= interior.bottom + profileHeight(interior.profile);

function hollowOf(entity: EntityRecord, offset: Transform): Hollow | null {
  const interior = interiorOf(entity);
  if (!interior) return null;
  const { bottom, profile, rect } = interior;
  const height = profileHeight(profile);
  const mouth = radiusAt(profile, height);
  const rim = Array.from({ length: RIM_POINTS }, (_, i): Vec3 => {
    const angle = (i / RIM_POINTS) * 2 * Math.PI;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    // En uno rectangular, las esquinas y el centro de cada lado.
    const point: Vec3 = rect
      ? [(Math.round(cos) * rect.width) / 2, bottom + height, (Math.round(sin) * rect.depth) / 2]
      : [cos * mouth, bottom + height, sin * mouth];
    return add(offset.position, rotate(offset.rotation, point));
  });
  return {
    entity,
    offset,
    interior,
    rim,
    opening: rect ? rect.width * rect.depth : Math.PI * mouth ** 2,
    capacity: profileVolume(profile),
  };
}

/** Lo que aparta el hueco: su contenido, agua o aire, ya se cuenta aparte como peso. */
function hollowCells({ interior, offset }: Hollow): Cell[] {
  const { bottom, profile, rect } = interior;
  if (rect) {
    const height = profileHeight(profile);
    const box = { kind: 'box', width: rect.width, height, depth: rect.depth } as const;
    return cellsOf(
      [{ shape: box, position: [0, bottom + height / 2, 0], rotation: [0, 0, 0, 1] }],
      offset,
    );
  }
  return cellsOf(
    profile.slice(1).map(([radius, y], i) => {
      const [below, from] = profile[i]!;
      const height = y - from;
      const mean = Math.sqrt((below ** 2 + below * radius + radius ** 2) / 3);
      return {
        shape: { kind: 'cylinder', radius: mean, height },
        position: [0, bottom + from + height / 2, 0],
        rotation: [0, 0, 0, 1],
      };
    }),
    offset,
  );
}

/** Prepara un cuerpo hecho de varias piezas. */
export function buildHull(
  pieces: readonly { readonly entity: EntityRecord; readonly offset: Transform }[],
): Hull {
  const hollows = pieces.flatMap(({ entity, offset }) => hollowOf(entity, offset) ?? []);
  const solid = pieces.flatMap(({ entity, offset }) =>
    // Lo que va dentro de un hueco no aparta más agua que el propio hueco.
    cellsOf(getEntityShapes(entity), offset).filter(
      ({ center }) =>
        !hollows.some(
          (hollow) =>
            hollow.entity !== entity && isWithin(hollow.interior, toLocal(hollow.offset, center)),
        ),
    ),
  );
  const cells = [...solid, ...hollows.flatMap(hollowCells)];
  const reach = cells.reduce(
    (most, { center, half }) => Math.max(most, Math.hypot(...center) + Math.hypot(...half)),
    0,
  );
  return { cells, hollows, reach };
}

/** Altura del agua en el mundo. */
const surfaceOf = ({ pose, interior, depth }: Basin) =>
  add(pose.position, rotate(pose.rotation, [0, interior.bottom + depth, 0]))[1];

/** El cuerpo puede estar tocando el agua. */
export function isNear({ reach }: Hull, body: Transform, { pose, interior }: Basin): boolean {
  const { rect, profile, bottom } = interior;
  const wide = rect ? Math.hypot(rect.width, rect.depth) / 2 : radiusAt(profile, 0);
  const [x, y, z] = subtract(body.position, pose.position);
  const tall = Math.hypot(wide, Math.abs(bottom) + profileHeight(profile));
  return Math.hypot(x, z) < tall + reach && Math.abs(y) < tall + reach;
}

/** Cuánto de un cuerpo está bajo el agua. Dentro de `dry`, los cascos que flotan en ella, no la hay. */
export function submerge(
  { cells }: Hull,
  body: Transform,
  basin: Basin,
  dry: readonly Basin[],
): Submersion | null {
  const surface = surfaceOf(basin);
  let [volume, waterline] = [0, 0];
  let moment: Vec3 = [0, 0, 0];
  for (const cell of cells) {
    const center = add(body.position, rotate(body.rotation, cell.center));
    // Fila de la vertical en la matriz de giro: cuánto mide el trozo de arriba abajo.
    const up = rotate(invert(multiply(body.rotation, cell.rotation)), [0, 1, 0]);
    const tall = up.reduce((sum, n, axis) => sum + Math.abs(n) * cell.half[axis as 0], 0);
    const under = Math.min((surface - center[1] + tall) / (2 * tall), 1);
    if (under <= 0) continue;
    const local = toLocal(basin.pose, center);
    if (!isWithinWalls(basin.interior, local) || local[1] < basin.interior.bottom - tall) continue;
    if (dry.some(({ interior, pose }) => isWithin(interior, toLocal(pose, center)))) continue;
    const part = cell.volume * under;
    volume += part;
    if (under < 1) waterline += cell.volume / (2 * tall);
    moment = add(moment, scale([center[0], center[1] - tall * (1 - under), center[2]], part));
  }
  return volume > 0 ? { volume, waterline, center: scale(moment, 1 / volume) } : null;
}

/** Parte de la velocidad a la que sale el agua por un agujero que llega a pasar. */
const DISCHARGE = 0.6;

/** m³/s que entran en un hueco cuyo borde ha quedado bajo el agua. Boca abajo, guarda el aire. */
export function flooding(hollow: Hollow, body: Transform, basin: Basin, gravity: number): number {
  const up = rotate(multiply(body.rotation, hollow.offset.rotation), [0, 1, 0]);
  if (up[1] < 0.1) return 0;
  const surface = surfaceOf(basin);
  const under = hollow.rim
    .map((point) => add(body.position, rotate(body.rotation, point)))
    .filter((point) => isWithinWalls(basin.interior, toLocal(basin.pose, point)))
    .map(([, y]) => surface - y)
    .filter((depth) => depth > 0);
  if (under.length === 0) return 0;
  const head = Math.max(...under);
  const open = hollow.opening * (under.length / hollow.rim.length);
  return DISCHARGE * open * Math.sqrt(2 * gravity * head);
}

/** Cuerpo de la física al que empuja el agua. */
interface FloatingBody {
  readonly center: Vec3;
  readonly velocity: Vec3;
  readonly angularVelocity: Vec3;
  readonly inverseMass: number;
  addVelocity(linear: Vec3, angular: Vec3): void;
  push(force: Vec3, torque: Vec3): void;
}

/** Cuánto frena el agua, por segundo, a algo que pesa lo mismo que la que aparta. */
const DRAG = { sideways: 0.3, vertical: 1.5, turning: 1.5 };
/** Y cuánto más por cada m/s, según lo grande que sea. */
const FORM_DRAG = 0.5;

/** Empuje de Arquímedes, en el centro del agua apartada, y resistencia del agua. */
export function pushUp(body: FloatingBody, wet: Submersion, gravity: number, dt: number): void {
  const { inverseMass } = body;
  if (inverseMass === 0) return;
  const lift = WATER * gravity * wet.volume;
  const ratio = WATER * wet.volume * inverseMass;
  // Lo que flota es un muelle; si es muy ligero, uno demasiado duro para un paso. Se cuenta con lo
  // que cambiará el empuje durante el propio paso, sin tocar el punto en el que se equilibra.
  const stiffness = 1 + dt * dt * WATER * gravity * wet.waterline * inverseMass;
  const [x, y, z] = body.velocity;
  const ahead = Math.max(lift - WATER * gravity * wet.waterline * y * dt, 0);
  const rise = Math.max((ahead * inverseMass - gravity) / stiffness + gravity, 0);

  const form = (FORM_DRAG * Math.hypot(x, y, z)) / Math.cbrt(wet.volume);
  const slow = (rate: number) => -1 + 1 / (1 + ratio * (rate + form) * dt);
  const [side, vertical] = [slow(DRAG.sideways), slow(DRAG.vertical)];
  const spin = body.angularVelocity;
  const calm = -1 + 1 / (1 + ratio * (DRAG.turning + Math.hypot(...spin)) * dt);

  const torque = cross(subtract(wet.center, body.center), [0, lift, 0]);
  body.push([0, rise / inverseMass, 0], scale(torque, 1 / stiffness));
  body.addVelocity([x * side, y * vertical, z * side], scale(spin, calm));
}
