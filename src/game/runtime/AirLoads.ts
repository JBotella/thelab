import type { Transform, Vec3 } from '@/core/math';
import type { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import { TUNNEL } from '@/game/level/windTunnel';
import { dragOf, type Facet } from '@/systems/flight/drag';
import { machDrag } from '@/systems/vehicles/sonic';
import { wingLoad } from '@/systems/flight/wing';

/** Lo que marca la balanza del túnel. */
export interface TunnelReading {
  /** N: hacia atrás, y hacia arriba. */
  readonly drag: number;
  readonly lift: number;
  /** m² de cara al viento, y coeficiente de resistencia; null sin viento. */
  readonly area: number;
  readonly coefficient: number;
  /** Veces la velocidad del sonido. */
  readonly mach: number;
  /** Un ala ha entrado en pérdida; null si no hay ninguna. */
  readonly stalled: boolean | null;
}

/** La forma de lo que hay en el túnel, que no depende del viento que haga. */
export interface Silhouette {
  readonly area: number;
  readonly coefficient: number;
  /** Lo que no es un ala, que se calcula aparte. */
  readonly plain: number;
}

/** Rayos con los que se mira su forma. */
const [ACROSS, UPRIGHT] = [30, 24];
const { x: X, from: FROM, to: TO, half: HALF, floor: FLOOR, top: TOP } = TUNNEL;

/** Mira lo que hay en el túnel desde delante y desde detrás. */
export function silhouetteOf(physics: PhysicsWorld, pieces: readonly EntityRecord[]): Silhouette {
  const wings = new Set<string>(
    pieces.filter(({ type }) => getPart(type).wing ?? getPart(type).tail).map(({ id }) => id),
  );
  const known = new Set<string>(pieces.map(({ id }) => id));
  const [wide, tall] = [(HALF * 2) / ACROSS, (TOP - FLOOR) / UPRIGHT];
  const look = (z: number, way: 1 | -1) => {
    const facets: Facet[] = [];
    let area = 0;
    for (let i = 0; i < ACROSS; i++) {
      for (let j = 0; j < UPRIGHT; j++) {
        const from: Vec3 = [X - HALF + (i + 0.5) * wide, FLOOR + 0.01 + (j + 0.5) * tall, z];
        const hit = physics.castRay(from, [0, 0, way], TO - FROM);
        if (!hit?.tag || !known.has(hit.tag)) continue;
        area += wide * tall;
        if (!wings.has(hit.tag)) facets.push({ area: wide * tall, facing: hit.normal[2] });
      }
    }
    return { facets, area };
  };
  const [front, rear] = [look(FROM, 1), look(TO, -1)];
  const { area: plain, coefficient } = dragOf(front.facets, rear.facets);
  return { area: front.area, coefficient, plain };
}

/** N que hace el aire en lo que hay en el túnel. */
export function tunnelLoad(
  shape: Silhouette,
  pieces: readonly EntityRecord[],
  poseOf: (id: EntityId) => Transform,
  speed: number,
  air: number,
  sound: number | null,
): TunnelReading {
  const pressure = 0.5 * air * speed * speed;
  // Al acercarse a la velocidad del sonido, el aire se aprieta y frena más de la cuenta.
  const mach = sound ? speed / sound : 0;
  let drag = pressure * shape.plain * shape.coefficient;
  let lift = 0;
  let stalled: boolean | null = null;
  for (const { id, type, params } of pieces) {
    const { wing, tail } = getPart(type);
    const flat = tail?.(params).flat;
    const model = wing?.(params) ?? (flat && { ...flat, tilt: 0, ailerons: false });
    if (!model) continue;
    const load = wingLoad(model, poseOf(id), air, () => [0, 0, -speed], flat ? { camber: 0 } : {});
    drag += load.force[2];
    lift += load.force[1];
    if (wing) stalled = stalled === true || load.stalled;
  }
  drag *= machDrag(mach);
  const coefficient = pressure > 0 && shape.area > 0 ? drag / (pressure * shape.area) : 0;
  return { drag, lift, area: shape.area, coefficient, mach, stalled };
}

/** Las casillas que ocupa, en un corte de lado por el plano `x`. */
export function profileOf(
  physics: PhysicsWorld,
  pieces: readonly EntityRecord[],
  x: number,
  columns: number,
  rows: number,
): Uint8Array {
  const known = new Set<string>(pieces.map(({ id }) => id));
  const [long, tall] = [(TO - FROM) / columns, (TOP - FLOOR) / rows];
  const solid = new Uint8Array(columns * rows);
  /** Entre dónde y dónde hay algo a lo largo de una línea, o null. */
  const spanOf = (from: Vec3, to: Vec3, axis: 1 | 2): [number, number] | null => {
    const far = to[axis] - from[axis];
    const way: Vec3 = axis === 1 ? [0, 1, 0] : [0, 0, 1];
    const back: Vec3 = axis === 1 ? [0, -1, 0] : [0, 0, -1];
    const near = physics.castRay(from, way, far);
    if (!near?.tag || !known.has(near.tag)) return null;
    const last = physics.castRay(to, back, far);
    return [near.point[axis], last?.tag && known.has(last.tag) ? last.point[axis] : to[axis]];
  };
  const uprights = Array.from({ length: columns }, (_, i) => {
    const z = FROM + (i + 0.5) * long;
    return spanOf([x, FLOOR + 0.01, z], [x, TOP, z], 1);
  });
  for (let j = 0; j < rows; j++) {
    const y = FLOOR + (j + 0.5) * tall;
    const along = spanOf(
      [x, Math.max(y, FLOOR + 0.01), FROM],
      [x, Math.max(y, FLOOR + 0.01), TO],
      2,
    );
    if (!along) continue;
    for (let i = 0; i < columns; i++) {
      const z = FROM + (i + 0.5) * long;
      const upright = uprights[i];
      if (z < along[0] || z > along[1] || !upright || y < upright[0] || y > upright[1]) continue;
      solid[j * columns + i] = 1;
    }
  }
  return solid;
}
