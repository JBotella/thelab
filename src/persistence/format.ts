import { isZone } from '@/core/clock';
import type { Place } from '@/entities/place';
import { parseSketch } from '@/entities/sketch';
import { clamp, scale, type Quat, type Vec3 } from '@/core/math';
import { supportOf } from '@/editor/mounting';
import {
  getConnectionKind,
  isLineKind,
  type ConnectionRecord,
  type LineKind,
} from '@/entities/connections';
import { clampParam } from '@/entities/params';
import {
  IDLE_RULE,
  MAX_CONDITIONS,
  OUTPUTS,
  RULE_MODES,
  SECONDS_RANGE,
  SIGNALS,
  type Condition,
  type Program,
  type Rule,
} from '@/entities/program';
import { getPart } from '@/entities/registry';
import type {
  EntityId,
  EntityRecord,
  ParamSpec,
  PartParams,
  WorldDocument,
} from '@/entities/types';
import { endsFor } from '@/systems/network/lines';
import { lightZones, RULE_LIMITS, type Lights } from '@/entities/simulation';
import { getMaterial, type MaterialId } from '@/materials/catalog';
import { moveBenches, TO_ROOMS, TO_THE_BACK, TO_THE_RIGHT, type Move } from './moveBenches';

export const CURRENT_VERSION = 8;

/** Contenido de un archivo .thelab.json. */
export interface LabFile {
  readonly app: 'the-lab';
  /** Milisegundos desde 1970. */
  readonly savedAt: number;
  readonly world: WorldDocument;
}

type Json = Record<string, unknown>;

/** Las lecciones no usan las salas. */
const moving = (moves: readonly Move[]) => (world: Json) =>
  String(world.id).startsWith('leccion-')
    ? world
    : {
        ...world,
        ...moveBenches(
          asObject(world.entities, 'piezas') as Record<string, object>,
          asObject(world.connections, 'uniones') as Record<string, object>,
          moves,
        ),
      };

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
  // Interruptores y reguladores.
  3: (world) => ({ ...world, controls: {} }),
  // Programas de los microcontroladores.
  4: (world) => ({ ...world, programs: {} }),
  // Las mesas de química y de electrónica tienen su sala.
  5: moving(TO_ROOMS),
  // Las salas pasan al fondo de la nave.
  6: moving(TO_THE_BACK),
  7: moving(TO_THE_RIGHT),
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

/** Una regla que no estaba en los laboratorios antiguos: si falta, se queda la normal. */
function optionalRule(
  simulation: Record<string, unknown>,
  key:
    | 'air'
    | 'friction'
    | 'temperature'
    | 'wind'
    | 'gusts'
    | 'sun'
    | 'hour'
    | 'pace'
    | 'clouds'
    | 'rain',
  what: string,
): Partial<Record<typeof key, number>> {
  const value = simulation[key];
  if (value === undefined) return {};
  const [min, max] = RULE_LIMITS[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)
    fail(what);
  return { [key]: value };
}

function parsePlace(value: unknown): Place | null {
  if (value === null) return null;
  const { name, latitude, longitude, zone } = asObject(value, 'lugar');
  const within = (n: unknown, most: number): number =>
    typeof n === 'number' && Math.abs(n) <= most ? n : fail('coordenadas del lugar');
  return {
    name: asText(name, 'lugar'),
    latitude: within(latitude, 90),
    longitude: within(longitude, 180),
    // Un huso que este equipo no conoce se queda en la hora solar.
    zone: typeof zone === 'string' && isZone(zone) ? zone : null,
  };
}

const parseDate = (value: unknown): string =>
  typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(Date.parse(value))
    ? value
    : fail('fecha');

function parseLights(value: unknown): Lights {
  const given = asObject(value, 'luces');
  return Object.fromEntries(
    lightZones.flatMap((zone) => {
      const on = given[zone];
      return typeof on === 'boolean' ? [[zone, on]] : [];
    }),
  );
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

/** Un cable o una tubería sin extremos válidos no se puede dibujar ni calcular. */
function parseTerminals(
  kind: LineKind,
  value: unknown,
  ends: readonly EntityRecord[],
): [string, string] {
  if (!Array.isArray(value) || value.length !== 2 || ends.length !== 2) fail('bornes del cable');
  const ids = value.map((id) => asText(id, 'borne'));
  if (!ends.every((entity, i) => endsFor(kind, entity).some(({ id }) => id === ids[i])))
    fail('bornes del cable');
  return [ids[0]!, ids[1]!];
}

function parseControls(value: unknown, entities: ReadonlyMap<string, EntityRecord>) {
  const controls: Record<string, number> = {};
  for (const [id, position] of Object.entries(asObject(value, 'mandos'))) {
    const entity = entities.get(id);
    const control = entity && getPart(entity.type).control;
    if (!control || control.momentary || typeof position !== 'number' || !Number.isFinite(position))
      continue;
    controls[id] = clamp(position, control.min, control.max);
  }
  return controls;
}

function parseRule(value: unknown): Rule {
  const raw = asObject(value, 'programa');
  const mode = RULE_MODES.find((known) => known.mode === raw.mode)?.mode ?? fail('programa');
  if (!Array.isArray(raw.conditions)) fail('programa');
  const conditions = raw.conditions.slice(0, MAX_CONDITIONS).map((item): Condition => {
    const condition = asObject(item, 'programa');
    const signal = SIGNALS.find((known) => known === condition.signal) ?? fail('programa');
    return { signal, on: condition.on === true };
  });
  const seconds = Number(raw.seconds);
  return {
    mode,
    conditions,
    match: raw.match === 'any' ? 'any' : 'all',
    seconds: Number.isFinite(seconds) ? clamp(seconds, ...SECONDS_RANGE) : IDLE_RULE.seconds,
  };
}

function parsePrograms(value: unknown, entities: ReadonlyMap<string, EntityRecord>) {
  const programs: Record<string, Program> = {};
  for (const [id, rules] of Object.entries(asObject(value, 'programas'))) {
    const entity = entities.get(id);
    const model = entity && getPart(entity.type).electrical?.(entity.params).model;
    if (model?.kind !== 'controller') continue;
    if (!Array.isArray(rules)) fail('programa');
    programs[id] = OUTPUTS.map((_, i) => (rules[i] ? parseRule(rules[i]) : IDLE_RULE));
  }
  return programs;
}

const isSameEnd = (ends: unknown) => Array.isArray(ends) && ends[0] === ends[1];

function parseConnection(
  value: unknown,
  entities: ReadonlyMap<string, EntityRecord>,
): ConnectionRecord {
  const raw = asObject(value, 'unión');
  const { kind, params } = getConnectionKind(asText(raw.kind, 'tipo de unión'));
  const a = asText(raw.a, 'pieza unida');
  const b = raw.b === null ? null : asText(raw.b, 'pieza unida');
  // Un cable sí puede ir de un borne a otro de la misma pieza: es un cortocircuito.
  const isLoop = a === b && !(isLineKind(kind) && !isSameEnd(raw.terminals));
  if (isLoop || !entities.has(a) || (b !== null && !entities.has(b))) fail('pieza unida');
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
    ...(kind === 'rope' && raw.route !== undefined && { route: parseRoute(raw.route, entities) }),
    ...(isLineKind(kind) && {
      terminals: parseTerminals(
        kind,
        raw.terminals,
        [a, b].flatMap((id) => (id === null ? [] : entities.get(id)!)),
      ),
    }),
  };
}

/** Poleas por las que pasa una cuerda. Si no hay ninguna, va recta de un extremo al otro. */
function parseRoute(value: unknown, entities: ReadonlyMap<string, EntityRecord>): EntityId[] {
  if (!Array.isArray(value)) fail('recorrido de la cuerda');
  return value.map((item) => {
    const id = asText(item, 'polea de la cuerda');
    const pulley = entities.get(id);
    if (!pulley || getPart(pulley.type).rotor?.(pulley.params).kind !== 'pulley') {
      fail('polea de la cuerda');
    }
    return id;
  });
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
    params: {
      ...parseParams(part.params, params),
      ...(part.sketch ? parseSketch(params, part.sketch) : {}),
    },
    materialId: material.id as MaterialId,
    anchored: raw.anchored === true,
  };
}

/**
 * Las versiones 0.12.0 y 0.12.1 olvidaban a qué pieza se unía cada una al montarla. Se deduce de
 * dónde está; si no toca nada, se queda suelta.
 */
function repairMounts(
  links: readonly unknown[],
  entities: ReadonlyMap<string, EntityRecord>,
): unknown[] {
  return links.flatMap((value) => {
    const link = asObject(value, 'unión');
    const piece = entities.get(String(link.a));
    if (link.b !== undefined || !piece) return [link];
    const { kind } = getConnectionKind(asText(link.kind, 'tipo de unión'));
    const anchorA = asNumbers(link.anchorA, 3, 'unión') as unknown as Vec3;
    const support = supportOf(piece, { kind, anchorA }, [...entities.values()]);
    return support ? [{ ...link, b: support.id }] : [];
  });
}

function parseWorld(value: unknown): { world: WorldDocument; damaged: number } {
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
  const ids = new Map(entities.map((entity) => [entity.id, entity]));
  const links = repairMounts(Object.values(asObject(raw.connections, 'uniones')), ids);
  // Una unión dañada se pierde ella sola: no puede impedir abrir todo lo demás.
  let damaged = 0;
  const connections = links.flatMap((link) => {
    try {
      return [parseConnection(link, ids)];
    } catch (error) {
      console.warn(error);
      damaged++;
      return [];
    }
  });
  if (!Array.isArray(raw.running)) fail('mecanismos en marcha');
  const simulation = asObject(raw.simulation, 'simulación');
  const world: WorldDocument = {
    schemaVersion: CURRENT_VERSION,
    id,
    name: asText(raw.name, 'nombre'),
    simulation: {
      gravity: asNumbers(simulation.gravity, 3, 'gravedad') as unknown as Vec3,
      ...optionalRule(simulation, 'air', 'densidad del aire'),
      ...optionalRule(simulation, 'friction', 'rozamiento'),
      ...optionalRule(simulation, 'temperature', 'temperatura'),
      ...optionalRule(simulation, 'wind', 'viento'),
      ...optionalRule(simulation, 'gusts', 'cambios del viento'),
      ...optionalRule(simulation, 'sun', 'sol'),
      ...optionalRule(simulation, 'hour', 'hora'),
      ...optionalRule(simulation, 'pace', 'paso del tiempo'),
      ...(simulation.place !== undefined && { place: parsePlace(simulation.place) }),
      ...(simulation.date !== undefined && { date: parseDate(simulation.date) }),
      ...optionalRule(simulation, 'clouds', 'nubes'),
      ...optionalRule(simulation, 'rain', 'lluvia'),
      ...(simulation.lights !== undefined && { lights: parseLights(simulation.lights) }),
    },
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: Object.fromEntries(connections.map((link) => [link.id, link])),
    running: raw.running.filter((id): id is string => ids.has(id as string)),
    controls: parseControls(raw.controls, ids),
    programs: parsePrograms(raw.programs, ids),
  };
  return { world, damaged };
}

export function serializeLab(world: WorldDocument, savedAt: number): string {
  const file: LabFile = { app: 'the-lab', savedAt, world };
  return JSON.stringify(file);
}

/** Valida por completo: un archivo puede venir de otra versión, de otra persona o dañado. */
export function parseLab(text: string): LabFile & { readonly damaged: number } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    fail('no es JSON');
  }
  const raw = asObject(json, 'estructura');
  if (raw.app !== 'the-lab') fail('no es de THE LAB');
  return { app: 'the-lab', savedAt: Number(raw.savedAt) || 0, ...parseWorld(raw.world) };
}
