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

/** Suma la luz que le llega en línea recta de cada lámpara. */
export function isLit(
  physics: PhysicsWorld,
  id: EntityId,
  pose: Transform,
  { origin, threshold }: LightSensor,
  lamps: readonly LampState[],
): boolean {
  const eye = toWorld(pose, origin);
  let light = 0;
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
