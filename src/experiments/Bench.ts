import { boundsOf } from '@/core/geometry';
import { IDENTITY, type Quat, type Vec3 } from '@/core/math';
import { placePart } from '@/editor/mounting';
import type { Fragment } from '@/editor/fragment';
import {
  createConnection,
  type ConnectionKind,
  type ConnectionRecord,
  type LineKind,
} from '@/entities/connections';
import { createEntity, getEntityShapes, type EntityOptions } from '@/entities/registry';
import type { EntityRecord, PartParams } from '@/entities/types';

/** Donde se monta un experimento. El origen es el centro del tablero, por arriba. */
export class Bench {
  readonly entities: EntityRecord[] = [];
  readonly connections: ConnectionRecord[] = [];
  private readonly controls: Record<string, number> = {};
  /** Lo que se deja en marcha. */
  readonly running: string[] = [];

  /** Con su centro en ese punto. */
  hang(type: string, position: Vec3, options: EntityOptions = {}, rotation: Quat = IDENTITY) {
    const entity = createEntity(type, { ...options, transform: { position, rotation } });
    this.entities.push(entity);
    return entity;
  }

  /** Apoyado a esa altura, sin girar o girado. */
  rest(
    type: string,
    [x, y, z]: Vec3,
    options: EntityOptions = {},
    rotation: Quat = IDENTITY,
  ): EntityRecord {
    const sample = createEntity(type, options);
    const { min } = boundsOf(getEntityShapes(sample), { position: [0, 0, 0], rotation });
    return this.hang(type, [x, y - min[1], z], options, rotation);
  }

  /** Fijo: de lo que cuelgan las cosas. */
  frame(size: Vec3, position: Vec3, materialId: EntityRecord['materialId'] = 'aluminium') {
    const [width, height, depth] = size;
    return this.hang('primitive.box', position, {
      name: 'Soporte',
      anchored: true,
      materialId,
      params: { width, height, depth },
    });
  }

  /** En el eje de otra: una polea en un motor. */
  mount(type: string, on: EntityRecord, options: EntityOptions = {}): EntityRecord {
    const [x, y, z] = on.transform.position;
    const { max } = boundsOf(getEntityShapes(on));
    const { entity, connection } = placePart(
      createEntity(type, options),
      { target: on, point: [x, y + max[1], z], normal: [0, 1, 0] },
      { yaw: 0, grid: null },
      this.entities,
    );
    this.entities.push(entity);
    if (connection) this.connections.push(connection);
    return entity;
  }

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

  /** Cable, tubería o manguera, de un borne a otro. */
  join(kind: LineKind, a: EntityRecord, from: string, b: EntityRecord, to: string): void {
    this.connections.push(createConnection(kind, a.id, b.id, { terminals: [from, to] }));
  }

  control(entity: EntityRecord, value: number): void {
    this.controls[entity.id] = value;
  }

  run(...entities: EntityRecord[]): void {
    this.running.push(...entities.map(({ id }) => id));
  }

  get fragment(): Fragment {
    const { entities, connections, controls } = this;
    return { entities, connections, controls, programs: {} };
  }
}

export interface Experiment {
  /** Se usa como clave: no debe cambiar. */
  readonly id: string;
  /** Cabe en un botón. */
  readonly name: string;
  /** Qué hacer con él, en una frase. */
  readonly note: string;
  readonly build: (bench: Bench) => void;
}

export function buildExperiment({ build }: Experiment): Bench {
  const bench = new Bench();
  build(bench);
  return bench;
}
