import type { Vec3 } from '@/core/math';
import { placePart } from '@/editor/mounting';
import { rescaleEntity } from '@/editor/transform';
import { createConnection, type CableKind, type ConnectionRecord } from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { BENCH_SCALE } from './benches';
import { HALF_D, HALF_W } from './dimensions';

const UP: Vec3 = [0, 1, 0];
/** Tablero de la mesa de electrónica. */
const TOP = 0.924;
/** Lo que sobresale el revestimiento de las paredes a la altura de los enchufes. */
const PANEL = 0.06;
const OUTLET_HEIGHT = 1.06;

const place = (type: string, point: Vec3, normal: Vec3, scale = 1, options: EntityOptions = {}) =>
  placePart(
    rescaleEntity(createEntity(type, options), scale),
    { target: null, point, normal },
    { yaw: normal === UP ? Math.PI : 0, grid: null },
    [],
  ).entity;

const join = (
  kind: CableKind,
  a: EntityRecord,
  from: string,
  b: EntityRecord,
  to: string,
): ConnectionRecord => createConnection(kind, a.id, b.id, { terminals: [from, to] });

/**
 * Enchufes en las paredes y dos circuitos en la mesa de electrónica: una bombilla con batería e
 * interruptor, y otra enchufada a través de un transformador.
 */
export function createSampleCircuits(): {
  entities: EntityRecord[];
  connections: ConnectionRecord[];
} {
  const outlet = (x: number, z: number, normal: Vec3) =>
    place('electric.outlet', [x, OUTLET_HEIGHT, z], normal);
  const onBench = (type: string, x: number, z: number, options?: EntityOptions) =>
    place(type, [x, TOP, z], UP, BENCH_SCALE, options);

  const battery = onBench('electric.battery', -5.45, 6.95);
  const toggle = onBench('electric.switch', -5.65, 6.75);
  const bulb = onBench('electric.bulb', -5.85, 6.95);

  const source = outlet(-6.35, HALF_D - PANEL, [0, 0, -1]);
  const transformer = onBench('electric.transformer', -6.2, 6.95);
  const lamp = onBench('electric.bulb', -6.45, 6.8);

  return {
    entities: [
      battery,
      toggle,
      bulb,
      source,
      transformer,
      lamp,
      outlet(-0.5, HALF_D - PANEL, [0, 0, -1]),
      outlet(HALF_W - PANEL, 3.5, [-1, 0, 0]),
      outlet(0.6, PANEL - HALF_D, [0, 0, 1]),
    ],
    connections: [
      join('wire', battery, '+', toggle, 'a'),
      join('wire', toggle, 'b', bulb, 'a'),
      join('wire', bulb, 'b', battery, '-'),
      join('cord', source, '+', transformer, 'in+'),
      join('cord', transformer, 'out+', lamp, 'a'),
    ],
  };
}
