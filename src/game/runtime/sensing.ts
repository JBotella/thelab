import {
  clamp,
  distance,
  dot,
  rotate,
  scale,
  subtract,
  type Transform,
  type Vec3,
} from '@/core/math';
import { boundsOf } from '@/core/geometry';
import { SUN_OFFSET } from '@/game/level/sun';
import { getMaterial } from '@/materials/catalog';
import type { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord, Sensor } from '@/entities/types';
import type { ElectricalReading } from '@/systems/electricity/devices';
import { toWorld } from '@/systems/electricity/terminals';
import type { GameRuntime } from './GameRuntime';

type BeamSensor = Extract<Sensor, { kind: 'beam' }>;
type LightSensor = Extract<Sensor, { kind: 'light' }>;

export interface Beam {
  readonly from: Vec3;
  readonly direction: Vec3;
  /** Hasta lo que lo corta, o hasta su alcance. */
  readonly length: number;
  readonly cut: boolean;
}

export function castBeam(
  physics: PhysicsWorld,
  id: EntityId,
  pose: Transform,
  { origin, range }: BeamSensor,
): Beam {
  const from = toWorld(pose, origin);
  const direction = rotate(pose.rotation, [0, 1, 0]);
  const hit = physics.castRay(from, direction, range, { ignored: new Set([id]), people: true });
  return { from, direction, length: hit ? distance(from, hit.point) : range, cut: hit !== null };
}

export interface LampState {
  readonly id: EntityId;
  readonly position: Vec3;
  /** W */
  readonly power: number;
}

/** De 0 a 1, o algo más si recibe más potencia de la suya. */
export function brightnessOf({ type, params }: EntityRecord, reading: ElectricalReading | null) {
  const lamp = getPart(type).lamp?.(params);
  return lamp && reading ? clamp((reading.voltage * reading.current) / lamp.power, 0, 2) : 0;
}

/** Las lámparas encendidas del laboratorio. */
export const findLamps = (runtime: GameRuntime): LampState[] =>
  runtime.activeEntities.flatMap((entity) => {
    const lamp = getPart(entity.type).lamp?.(entity.params);
    const power = lamp ? lamp.power * runtime.brightnessOf(entity) : 0;
    if (!lamp || power <= 0) return [];
    const pose = runtime.poseOf(entity.id) ?? entity.transform;
    return [{ id: entity.id, position: toWorld(pose, lamp.position), power }];
  });

/** Cuánto deja pasar una pieza transparente. */
const CLEARNESS = 0.85;
/** Puntos de cada lado de una placa en los que se mira si le da la luz. */
const SAMPLES = 3;
/** Más allá del techo y del patio: si no hay nada antes, se ve el sol. */
const SKY = 80;

/**
 * W/m² de media que recibe la cara de arriba de una pieza, del sol y de las lámparas. Cuenta cuánto
 * la miran de frente y las sombras que les hagan otras piezas, el edificio o una persona.
 */
export function lightOn(
  physics: PhysicsWorld,
  { id, type, params }: EntityRecord,
  pose: Transform,
  sun: number,
  lamps: readonly LampState[],
  materialOf: (id: EntityId) => string | undefined,
): number {
  const { min, max } = boundsOf(getPart(type).shapes(params));
  const normal = rotate(pose.rotation, [0, 1, 0]);
  /** De 0 a 1: lo que deja pasar lo que hay hasta la luz. */
  const clear = (from: Vec3, direction: Vec3, far: number, lamp?: EntityId): number => {
    const ignored = new Set(lamp ? [id, lamp] : [id]);
    for (let passed = 1; ; passed *= CLEARNESS) {
      const hit = physics.castRay(from, direction, far, { ignored, people: true });
      if (!hit) return passed;
      const material = hit.tag ? materialOf(hit.tag) : undefined;
      if (!material || (getMaterial(material).visual.opacity ?? 1) === 1) return 0;
      ignored.add(hit.tag!);
    }
  };
  const toSun = scale(SUN_OFFSET, 1 / Math.hypot(...SUN_OFFSET));
  const facing = sun * Math.max(0, dot(toSun, normal));
  let total = 0;
  for (let i = 0; i < SAMPLES ** 2; i++) {
    const [u, v] = [((i % SAMPLES) + 0.5) / SAMPLES, (Math.floor(i / SAMPLES) + 0.5) / SAMPLES];
    const point = toWorld(pose, [
      min[0] + (max[0] - min[0]) * u,
      max[1] + 0.002,
      min[2] + (max[2] - min[2]) * v,
    ]);
    if (facing > 0) total += facing * clear(point, toSun, SKY);
    for (const lamp of lamps) {
      const path = subtract(lamp.position, point);
      const length = Math.max(Math.hypot(...path), 0.01);
      const direction = scale(path, 1 / length);
      const cosine = dot(direction, normal);
      if (cosine <= 0) continue;
      const light = (lamp.power * cosine) / (4 * Math.PI * length * length);
      total += light * clear(point, direction, length, lamp.id);
    }
  }
  return total / SAMPLES ** 2;
}

/** Suma la luz que le llega en línea recta de cada lámpara. */
export function isLit(
  physics: PhysicsWorld,
  id: EntityId,
  pose: Transform,
  { origin, threshold }: LightSensor,
  lamps: readonly LampState[],
  /** W/m² que ya le dan los rayos. */
  beams: number,
): boolean {
  const eye = toWorld(pose, origin);
  let light = beams;
  for (const lamp of lamps) {
    const path = subtract(lamp.position, eye);
    const squared = Math.max(dot(path, path), 1e-4);
    const length = Math.sqrt(squared);
    const ignored = new Set([id, lamp.id]);
    const shade = physics.castRay(eye, scale(path, 1 / length), length, { ignored, people: true });
    if (!shade) light += lamp.power / (4 * Math.PI * squared);
  }
  return light >= threshold;
}
