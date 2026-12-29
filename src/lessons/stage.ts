import { IDENTITY, type Vec3 } from '@/core/math';
import { moveFragment } from '@/editor/fragment';
import { Bench } from '@/experiments/Bench';
import { placePart } from '@/editor/mounting';
import {
  createConnection,
  type ConnectionKind,
  type ConnectionRecord,
  type LineKind,
} from '@/entities/connections';
import { createEntity, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, PartParams } from '@/entities/types';

/** En el suelo, o montada en otra pieza a cierta altura del mundo. */
type Spot =
  | { readonly x: number; readonly z: number; readonly yaw?: number }
  | { readonly on: EntityRecord; readonly y: number };

/** Monta lo que una lección trae ya puesto, con las mismas reglas que usa el jugador. */
export class Stage {
  readonly entities: EntityRecord[] = [];
  readonly connections: ConnectionRecord[] = [];

  put(type: string, spot: Spot, options: EntityOptions = {}): EntityRecord {
    const target = 'on' in spot ? spot.on : null;
    const point: Vec3 =
      'on' in spot
        ? [spot.on.transform.position[0], spot.y, spot.on.transform.position[2]]
        : [spot.x, 0, spot.z];
    const { entity, connection } = placePart(
      createEntity(type, options),
      { target, point, normal: [0, 1, 0] },
      { yaw: ('yaw' in spot && spot.yaw) || 0, grid: null },
      this.entities,
    );
    this.entities.push(entity);
    if (connection) this.connections.push(connection);
    return entity;
  }

  /** Fija o en el aire, tal cual, sin apoyarla en nada. */
  hang(type: string, position: Vec3, options: EntityOptions = {}): EntityRecord {
    const entity = createEntity(type, {
      ...options,
      transform: { position, ...options.transform },
    });
    this.entities.push(entity);
    return entity;
  }

  /** Unión que no va de borne a borne. `a` es la pieza que se mueve. */
  link(
    kind: Exclude<ConnectionKind, LineKind>,
    a: EntityRecord,
    b: EntityRecord,
    options: Parameters<typeof createConnection>[3] = {},
    params: PartParams = {},
  ): void {
    const link = createConnection(kind, a.id, b.id, options);
    this.connections.push({ ...link, params: { ...link.params, ...params } });
  }

  join(kind: LineKind, a: EntityRecord, from: string, b: EntityRecord, to: string): void {
    this.connections.push(createConnection(kind, a.id, b.id, { terminals: [from, to] }));
  }
}

const TABLE = { x: 1.5, z: 1.5, height: 0.8, depth: 1.1 } as const;

/** Lo que trae una lección, montado sobre una mesa de ese largo como en las del laboratorio. */
export const onTable = (length: number, build: (bench: Bench) => void) => () => {
  const bench = new Bench();
  build(bench);
  const { x, z, height, depth } = TABLE;
  const table = createEntity('primitive.box', {
    name: 'Mesa',
    anchored: true,
    materialId: 'wood',
    params: { width: length, height, depth },
    transform: { position: [x, height / 2, z] },
  });
  const { entities, connections, controls } = moveFragment(bench.fragment, {
    position: [x, height, z],
    rotation: IDENTITY,
  });
  return { entities: [table, ...entities], connections, controls };
};

/** Para escribir el montaje de una lección en una sola función. */
export const staged = (build: (stage: Stage) => void) => () => {
  const stage = new Stage();
  build(stage);
  return stage;
};
