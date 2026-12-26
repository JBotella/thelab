import {
  add,
  distance,
  inverse,
  compose,
  rotate,
  scale,
  type Transform,
  type Vec3,
} from '@/core/math';
import type { Shape } from '@/core/shapes';
import type { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import { getEntityShapes, getPart } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import { getMaterial } from '@/materials/catalog';
import { toWorld } from '@/systems/electricity/terminals';
import { indexAt, reflect, refract } from '@/systems/optics/light';
import { crossShape } from '@/systems/optics/surfaces';

/** Camino de un rayo de un solo color. */
export interface LightPath {
  readonly source: EntityId;
  /** m */
  readonly radius: number;
  /** nm */
  readonly wavelength: number;
  /** Parte de la luz del rayo que lleva: menos de 1 si salió junto a otros colores. */
  readonly share: number;
  /** El primero es el mismo objeto en todos los colores de un mismo rayo. */
  readonly points: readonly Vec3[];
  /** W que llegan al final. */
  readonly power: number;
  /** m de radio de la mancha: crece con la distancia, y una lente la encoge. */
  readonly spot: number;
  /** m recorridos. */
  readonly length: number;
  /** Hacia fuera de donde da; null si no da en nada. */
  readonly normal: Vec3 | null;
  /** Pieza en la que acaba; null si es el edificio, una persona o el infinito. */
  readonly end: EntityId | null;
}

/** W/m² en la mancha de un rayo. */
export const BEAM_LIGHT = 1000;
/** m */
const REACH = 60;
const MAX_TURNS = 40;
/** m: para no chocar con la superficie de la que acaba de salir. */
const SKIN = 1e-4;
/** m de radio de un rayo al salir, y lo más que lo puede concentrar una lente. */
const WAIST = 0.001;
const TIGHTEST = 1e-4;

interface Clear {
  readonly shape: Shape;
  readonly pose: Transform;
  readonly toShape: Transform;
  readonly glass: { readonly a: number; readonly b: number };
  /** m, si es una lente. */
  readonly focal: number | null;
}

interface Scene {
  readonly physics: PhysicsWorld;
  readonly entities: readonly EntityRecord[];
  readonly poseOf: (entity: EntityRecord) => Transform;
  readonly isOn: (entity: EntityRecord) => boolean;
}

/** Sigue cada rayo encendido por espejos y vidrios hasta que algo lo para. */
export function traceBeams({ physics, entities, poseOf, isOn }: Scene): LightPath[] {
  const emitters = entities.filter((entity) => getPart(entity.type).emitter && isOn(entity));
  if (emitters.length === 0) return [];
  const opticalOf = ({ materialId }: EntityRecord) => getMaterial(materialId).optical;
  const mirrors = new Set(entities.filter((e) => opticalOf(e) === 'mirror').map(({ id }) => id));
  const glasses = entities.filter((entity) => typeof opticalOf(entity) === 'object');
  // El vidrio lo sigue la óptica con sus caras exactas: la física solo ve lo opaco.
  const ignored = new Set<string>(glasses.map(({ id }) => id));
  const solids = glasses.flatMap((entity) =>
    getEntityShapes(entity).map((placed): Clear => {
      const pose = compose(poseOf(entity), placed);
      const glass = opticalOf(entity) as Clear['glass'];
      const isLens = placed.shape.kind === 'lens';
      const focal = isLens ? (getPart(entity.type).focal?.(entity.params) ?? null) : null;
      return { shape: placed.shape, pose, toShape: inverse(pose), glass, focal };
    }),
  );
  const cross = ({ shape, pose, toShape }: Clear, from: Vec3, direction: Vec3) => {
    const found = crossShape(shape, toWorld(toShape, from), rotate(toShape.rotation, direction));
    return found && { ...found, normal: rotate(pose.rotation, found.normal) };
  };

  const follow = (start: Vec3, along: Vec3, wavelength: number, divergence: number) => {
    // Lo ancho que va y lo que se abre por metro, siguiendo su borde.
    let [wide, opening, length] = [WAIST, divergence, 0];
    const points = [start];
    let [at, direction, inside] = [start, along, null as Clear | null];
    const moveTo = (point: Vec3) => {
      const step = distance(at, point);
      wide += opening * step;
      length += step;
      at = point;
      points.push(point);
    };
    const result = (end: EntityId | null, normal: Vec3 | null) => ({
      points,
      end,
      normal,
      length,
      spot: Math.max(Math.abs(wide), TIGHTEST),
    });
    for (let turn = 0; turn < MAX_TURNS; turn++) {
      const from = add(at, scale(direction, SKIN));
      let next: { solid: Clear; distance: number; normal: Vec3 } | null = null;
      for (const solid of inside ? [inside] : solids) {
        const found = cross(solid, from, direction);
        if (found && (!next || found.distance < next.distance)) next = { solid, ...found };
      }
      const hit = inside
        ? null
        : physics.castRay(from, direction, next?.distance ?? REACH, { ignored, people: true });
      if (next && !hit) {
        moveTo(add(from, scale(direction, next.distance)));
        const index = indexAt(next.solid.glass, wavelength);
        const bent = refract(direction, next.normal, inside ? index : 1 / index);
        if (bent && inside?.focal) opening -= wide / inside.focal;
        if (bent) inside = inside ? null : next.solid;
        direction = bent ?? reflect(direction, next.normal);
        continue;
      }
      moveTo(hit?.point ?? add(from, scale(direction, inside ? 0 : REACH)));
      if (!hit?.tag || !mirrors.has(hit.tag)) return result(hit?.tag ?? null, hit?.normal ?? null);
      direction = reflect(direction, hit.normal);
    }
    return result(null, null);
  };

  return emitters.flatMap((entity) => {
    const pose = poseOf(entity);
    const {
      origins,
      radius,
      wavelengths,
      power = 0,
      divergence = 0,
    } = getPart(entity.type).emitter!(entity.params);
    const direction = rotate(pose.rotation, [1, 0, 0]);
    return origins.flatMap((origin) => {
      const start = toWorld(pose, origin);
      return wavelengths.map((wavelength): LightPath => ({
        source: entity.id,
        radius,
        wavelength,
        share: 1 / wavelengths.length,
        power: power / wavelengths.length,
        ...follow(start, direction, wavelength, divergence),
      }));
    });
  });
}

/** W/m² que dejan los rayos en una pieza. */
export const beamLightOn = (paths: readonly LightPath[], id: EntityId) =>
  paths.reduce((sum, { end, share }) => sum + (end === id ? share * BEAM_LIGHT : 0), 0);
