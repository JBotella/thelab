import { scale, type Quat, type Vec3 } from '@/core/math';
import { getConnectionKind, type ConnectionRecord } from '@/entities/connections';
import { clampParam } from '@/entities/params';
import { getPart } from '@/entities/registry';
import type { EntityRecord, ParamSpec, PartParams, WorldDocument } from '@/entities/types';
import { getMaterial, type MaterialId } from '@/materials/catalog';

export const CURRENT_VERSION = 3;

/** Contenido de un archivo .thelab.json. */
export interface LabFile {
  readonly app: 'the-lab';
  /** Milisegundos desde 1970. */
  readonly savedAt: number;
  readonly world: WorldDocument;
}

type Json = Record<string, unknown>;

/**
 * Cada entrada convierte un mundo de esa versión en uno de la siguiente. Al cambiar el
 * formato se sube CURRENT_VERSION y se añade aquí el paso desde la anterior.
 */
const migrations: Readonly<Record<number, (world: Json) => Json>> = {
  // Las piezas pueden estar sujetas.
  1: (world) => ({
    ...world,
    entities: Object.fromEntries(
      Object.entries(asObject(world.entities, 'piezas')).map(([id, entity]) => [
        id,
        { ...asObject(entity, 'pieza'), anchored: false },
      ]),
    ),
  }),
  // Uniones entre piezas y mecanismos siempre en marcha.
  2: (world) => ({ ...world, connections: {}, running: [] }),
};

function fail(reason: string): never {
  throw new Error(`El archivo no es un laboratorio válido: ${reason}`);
}

function asObject(value: unknown, what: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(what);
  return value as Json;
}

function asText(value: unknown, what: string): string {
  return typeof value === 'string' && value ? value.slice(0, 100) : fail(what);
}

function asNumbers(value: unknown, count: number, what: string): number[] {
  const valid =
    Array.isArray(value) && value.length === count && value.every((n) => Number.isFinite(n));
  return valid ? (value as number[]) : fail(what);
}

/** Un parámetro añadido en una versión posterior toma su valor por defecto. */
const parseParams = (specs: readonly ParamSpec[], given: Json): PartParams =>
  Object.fromEntries(
    specs.map((spec) => {
      const value = given[spec.key];
      const valid = typeof value === 'number' && Number.isFinite(value);
      return [spec.key, clampParam(spec, valid ? value : spec.default)];
    }),
  );

function parseConnection(value: unknown, entities: ReadonlySet<string>): ConnectionRecord {
  const raw = asObject(value, 'unión');
  const { kind, params } = getConnectionKind(asText(raw.kind, 'tipo de unión'));
  const a = asText(raw.a, 'pieza unida');
  const b = raw.b === null ? null : asText(raw.b, 'pieza unida');
  if (a === b || !entities.has(a) || (b !== null && !entities.has(b))) fail('pieza unida');
  const vector = (key: string) => asNumbers(raw[key], 3, 'unión') as unknown as Vec3;
  const axis = vector('axis');
  const length = Math.hypot(...axis);
  if (length < 1e-6) fail('eje de la unión');
  return {
    id: asText(raw.id, 'identificador de unión'),
    kind,
    a,
    b,
    anchorA: vector('anchorA'),
    anchorB: vector('anchorB'),
    axis: scale(axis, 1 / length),
    params: parseParams(params, asObject(raw.params, 'parámetros')),
  };
}

function parseEntity(value: unknown): EntityRecord {
  const raw = asObject(value, 'pieza');
  const transform = asObject(raw.transform, 'transformación');
  const params = asObject(raw.params, 'parámetros');
  // getPart y getMaterial fallan con un mensaje claro si esta versión no los conoce.
  const part = getPart(asText(raw.type, 'tipo de pieza'));
  const material = getMaterial(asText(raw.materialId, 'material'));

  const rotation = asNumbers(transform.rotation, 4, 'rotación');
  const length = Math.hypot(...rotation);
  if (length < 1e-6) fail('rotación');
  return {
    id: asText(raw.id, 'identificador de pieza'),
    type: part.type,
    name: asText(raw.name, 'nombre de pieza'),
    transform: {
      position: asNumbers(transform.position, 3, 'posición') as unknown as Vec3,
      rotation: rotation.map((n) => n / length) as unknown as Quat,
    },
    params: parseParams(part.params, params),
    materialId: material.id as MaterialId,
    anchored: raw.anchored === true,
  };
}

function parseWorld(value: unknown): WorldDocument {
  let raw = asObject(value, 'mundo');
  let version = Number(raw.schemaVersion);
  if (!Number.isInteger(version) || version < 1) fail('versión');
  if (version > CURRENT_VERSION) {
    throw new Error('Este laboratorio se guardó con una versión más nueva de THE LAB');
  }
  for (; version < CURRENT_VERSION; version++) raw = migrations[version]!(raw);

  const id = asText(raw.id, 'identificador');
  if (!/^[a-z0-9-]{1,64}$/.test(id)) fail('identificador');
  const entities = Object.values(asObject(raw.entities, 'piezas')).map(parseEntity);
  const ids = new Set(entities.map((entity) => entity.id));
  const connections = Object.values(asObject(raw.connections, 'uniones')).map((link) =>
    parseConnection(link, ids),
  );
  if (!Array.isArray(raw.running)) fail('mecanismos en marcha');
  const simulation = asObject(raw.simulation, 'simulación');
  return {
    schemaVersion: CURRENT_VERSION,
    id,
    name: asText(raw.name, 'nombre'),
    simulation: { gravity: asNumbers(simulation.gravity, 3, 'gravedad') as unknown as Vec3 },
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(connections.map((link) => [link.id, link])),
    running: raw.running.filter((id): id is string => ids.has(id as string)),
  };
}

export function serializeLab(world: WorldDocument, savedAt: number): string {
  const file: LabFile = { app: 'the-lab', savedAt, world };
  return JSON.stringify(file);
}

/** Valida por completo: un archivo puede venir de otra versión, de otra persona o dañado. */
export function parseLab(text: string): LabFile {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    fail('no es JSON');
  }
  const raw = asObject(json, 'estructura');
  if (raw.app !== 'the-lab') fail('no es de THE LAB');
  return { app: 'the-lab', savedAt: Number(raw.savedAt) || 0, world: parseWorld(raw.world) };
}
