import { outerRadius, pitchRadius, toothOverlap, type GearSize } from '@/core/gear';
import {
  add,
  invert,
  multiply,
  quatAround,
  rotate,
  scale,
  snap,
  subtract,
  ZERO,
  type Vec3,
} from '@/core/math';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord, Rotor, WorldDocument } from '@/entities/types';
import { areParallel, gearsMesh, offsetBetween, rotorOf } from '@/systems/mechanics/transmission';
import { carriedBy, relocate, rootOf } from './carrying';
import { withEntities } from './history';

const UP: Vec3 = [0, 1, 0];
type Entities = readonly EntityRecord[];
type Gear = Extract<Rotor, { kind: 'gear' }>;
type Pair = readonly [EntityId, EntityId];

const gearOf = (entity: EntityRecord): Gear | null => {
  const rotor = rotorOf(entity);
  return rotor?.kind === 'gear' ? rotor : null;
};

/** Desvío admitido entre los centros, en módulos, para que el encaje sea bueno. */
const TOLERANCE = 0.5;

const sameTeeth = (a: GearSize, b: GearSize) => Math.abs(a.module - b.module) < 1e-6;

/** Engranajes que giran en el mismo plano, con la distancia entre sus centros. */
function coplanarGears(entity: EntityRecord, entities: Entities) {
  const gear = gearOf(entity);
  if (!gear) return [];
  return entities.flatMap((other) => {
    const size = other.id === entity.id ? null : gearOf(other);
    if (!size || !areParallel(other, entity)) return [];
    const { radial, axial } = offsetBetween(other, entity);
    const distance = Math.hypot(...radial);
    // Dos en el mismo eje no se tocan por los dientes.
    if (distance < 1e-3 || Math.abs(axial) >= (gear.height + size.height) / 2) return [];
    return [{ other, size, distance }];
  });
}

/** El mismo engranaje con otros dientes; null si no puede tener tantos, o tan pocos. */
function withTeeth(entity: EntityRecord, module: number, wanted: number): EntityRecord | null {
  const teeth = Math.round(wanted);
  const { min, max } = getPart(entity.type).params.find(({ key }) => key === 'teeth')!;
  if (teeth < min || teeth > max) return null;
  return { ...entity, params: { ...entity.params, teeth, module } };
}

/** Lo gira para que sus dientes entren en los huecos de `other` y, si puede, lo pone a la distancia exacta. */
function meshWith(entity: EntityRecord, other: EntityRecord, canMove: boolean): EntityRecord {
  const [gear, size] = [gearOf(entity)!, gearOf(other)!];
  const { radial } = offsetBetween(other, entity);
  const distance = Math.hypot(...radial);
  const toOther = invert(other.transform.rotation);
  // Ángulos alrededor del eje del vecino, desde su primer diente.
  const angleOf = (direction: Vec3) => {
    const [x, , z] = rotate(toOther, direction);
    return Math.atan2(-z, x);
  };
  const contact = angleOf(radial);
  const current = angleOf(rotate(entity.transform.rotation, [1, 0, 0]));
  // En el punto de contacto, el hueco de uno coincide con el diente del otro. Vale cualquier
  // diente: se toma el más cercano al giro que ya tiene.
  const step = (2 * Math.PI) / gear.teeth;
  const wanted = contact + Math.PI + (contact * size.teeth) / gear.teeth + step / 2;
  const turn = wanted - snap(wanted, step, current);

  const exact = pitchRadius(gear) + pitchRadius(size);
  const shift = canMove ? scale(radial, exact / distance - 1) : ZERO;
  const axis = rotate(other.transform.rotation, UP);
  return {
    ...entity,
    transform: {
      position: add(entity.transform.position, shift),
      rotation: multiply(quatAround(axis, turn), entity.transform.rotation),
    },
  };
}

/**
 * Qué puede cambiar un engranaje al acercarse a otro. `move`: su sitio y, si los tenía de otro
 * tamaño, sus dientes. `teeth`: su centro ya está decidido, así que llena la distancia con dientes.
 * `turn`: nada más que su giro, y solo si ya se tocan, para que los dientes no se atraviesen.
 */
type Fit = 'move' | 'teeth' | 'turn';

/** Encaja un engranaje con el vecino más cercano: los dientes de uno, en los huecos del otro. */
export function alignGear(entity: EntityRecord, entities: Entities, fit: Fit): EntityRecord {
  const gear = gearOf(entity);
  if (!gear) return entity;
  const radius = pitchRadius(gear);
  let best: { gap: number; fitted: EntityRecord } | undefined;
  for (const { other, size, distance } of coplanarGears(entity, entities)) {
    const gap = Math.abs(distance - radius - pitchRadius(size));
    if (gap >= (best?.gap ?? Infinity)) continue;
    if (fit === 'turn') {
      if (gearsMesh(entity, other)) best = { gap, fitted: meshWith(entity, other, false) };
      continue;
    }
    const canMove = fit === 'move';
    const reach = canMove ? Math.max(2 * gear.module, radius * 0.4) : 2 * size.module;
    if (gap > reach) continue;
    const fits = sameTeeth(gear, size) && (canMove || gap < TOLERANCE * size.module);
    const wanted = canMove ? radius : distance - pitchRadius(size);
    const fitted = fits ? entity : withTeeth(entity, size.module, (2 * wanted) / size.module);
    if (fitted) best = { gap, fitted: meshWith(fitted, other, canMove) };
  }
  return best?.fitted ?? entity;
}

/** Igual, para un bloque que se mueve entero: por ejemplo, un eje con sus engranajes. */
export function alignBlock(
  world: WorldDocument,
  block: ReadonlySet<EntityId>,
  magnet: boolean,
): WorldDocument {
  const others = Object.values(world.entities).filter(({ id }) => !block.has(id));
  for (const id of block) {
    const gear = world.entities[id]!;
    const aligned = alignGear(gear, others, magnet ? 'move' : 'turn');
    if (aligned !== gear) return relocate(world, aligned, block);
  }
  return world;
}

const meshedPairs = (entities: Entities): Pair[] => {
  const gears = entities.filter((entity) => gearOf(entity));
  return gears.flatMap((a, i) =>
    gears.slice(i + 1).flatMap((b) => (gearsMesh(a, b) ? [[a.id, b.id] as const] : [])),
  );
};

/**
 * Vuelve a juntar los engranajes de `pairs` después de que cambie el tamaño de `edited`. El motor,
 * si hay, se queda quieto, y cada eje sigue al anterior con todo lo que lleva montado.
 */
function remesh(
  before: WorldDocument,
  after: WorldDocument,
  pairs: readonly Pair[],
  edited: EntityId,
): WorldDocument {
  const both = pairs.flatMap(([a, b]): Pair[] => [
    [a, b],
    [b, a],
  ]);
  const root = new Map(both.map(([id]) => [id, rootOf(after, id)]));
  const start = root.get(edited);
  if (start === undefined) return after;

  const linked = new Set([start]);
  for (const block of linked) {
    for (const [a, b] of both) if (root.get(a) === block) linked.add(root.get(b)!);
  }
  const hasDrive = (block: EntityId) =>
    [...carriedBy(after, [block])].some(
      (id) => getPart(after.entities[id]!.type).spindle?.joint === 'hinge',
    );

  let world = after;
  const placed = new Set([[...linked].find(hasDrive) ?? start]);
  for (const block of placed) {
    for (const [a, b] of both) {
      const next = root.get(b)!;
      if (root.get(a) !== block || placed.has(next)) continue;
      placed.add(next);
      const [fixed, moving] = [world.entities[a]!, world.entities[b]!];
      const shift = subtract(fixed.transform.position, before.entities[a]!.transform.position);
      const untouched = fixed === before.entities[a] && moving === before.entities[b];
      const isNew = !gearsMesh(before.entities[a]!, before.entities[b]!);
      if (untouched && !isNew) continue;
      // Primero sigue al anterior, y después se ajusta a su nuevo tamaño.
      const { position, rotation } = moving.transform;
      const followed = { ...moving, transform: { position: add(position, shift), rotation } };
      world = relocate(world, meshWith(followed, fixed, true), carriedBy(world, [next]));
    }
  }
  return world;
}

/** Tras cambiar el tamaño de un engranaje que ya engranaba, acerca o aleja a los demás. */
export function keepMeshed(before: WorldDocument, after: WorldDocument): WorldDocument {
  const edited = Object.values(after.entities).find((entity) => {
    const [old, now] = [before.entities[entity.id], gearOf(entity)];
    const size = old && old !== entity ? gearOf(old) : null;
    return size && now && (size.teeth !== now.teeth || !sameTeeth(size, now));
  });
  if (!edited) return after;
  return remesh(before, after, meshedPairs(Object.values(before.entities)), edited.id);
}

/** Módulos que pueden rozarse los dientes sin que se vea. */
const GRAZE = 0.08;
/** Módulos que pueden acercarse de más dos engranajes sin tocarse al girar. */
const CROWDED = 0.2;

/** Sus dientes se meten unos en otros, o lo harían en cuanto girasen. */
export function teethClash(a: EntityRecord, b: EntityRecord): boolean {
  const [ga, gb] = [gearOf(a), gearOf(b)];
  if (!ga || !gb || a.id === b.id || !areParallel(a, b)) return false;
  const { radial, axial } = offsetBetween(a, b);
  const distance = Math.hypot(...radial);
  // En el mismo eje no se tocan por los dientes. Apoyado uno en otro, tampoco.
  if (distance < 1e-3 || Math.abs(axial) >= (ga.height + gb.height) / 2 - 1e-4) return false;
  if (distance >= outerRadius(ga) + outerRadius(gb) - 1e-6) return false;
  if (!sameTeeth(ga, gb)) return true;
  if (pitchRadius(ga) + pitchRadius(gb) - distance > CROWDED * ga.module) return true;
  const toA = invert(a.transform.rotation);
  const angleOf = (direction: Vec3) => {
    const [x, , z] = rotate(toA, direction);
    return Math.atan2(-z, x);
  };
  const towards = angleOf(radial);
  const turnB = angleOf(rotate(b.transform.rotation, [1, 0, 0])) - towards;
  return toothOverlap(ga, -towards, gb, turnB, distance) > GRAZE * ga.module;
}

/**
 * Tras un cambio, los engranajes que se han movido o girado vuelven a poner sus dientes en los
 * huecos de los vecinos. null si aun así alguno se mete en otro en el que no estaba.
 */
export function keepTeethApart(before: WorldDocument, after: WorldDocument): WorldDocument | null {
  const pieces = Object.values(after.entities);
  const changed = pieces.filter((piece) => {
    const old = before.entities[piece.id];
    // Lo nuevo ya se comprueba al colocarlo.
    if (!old || !gearOf(piece)) return false;
    return old.transform !== piece.transform || old.params !== piece.params;
  });
  let world = after;
  for (const { id } of changed) {
    const now = Object.values(world.entities);
    const gear = world.entities[id]!;
    const others = now.filter((other) => other.id !== id);
    if (!others.some((other) => teethClash(gear, other))) continue;
    const turned = alignGear(gear, others, 'turn');
    if (turned !== gear) world = relocate(world, turned, carriedBy(world, [rootOf(world, id)]));
    const isNew = Object.values(world.entities).some((other) => {
      if (!teethClash(world.entities[id]!, other)) return false;
      const [was, wasOther] = [before.entities[id], before.entities[other.id]];
      return !was || !wasOther || !teethClash(was, wasOther);
    });
    if (isNew) return null;
  }
  return world;
}

/** Un engranaje que toca a otro. */
export interface GearContact {
  readonly other: EntityRecord;
  /** Se mueven el uno al otro. Si no, es que sus discos se pisan. */
  readonly turns: boolean;
  /** Vueltas que da el otro por cada una de este. */
  readonly ratio: number;
  /** Qué le falta al encaje: en una máquina de verdad, acabaría atascándose o resbalando. */
  readonly flaw: 'teeth' | 'near' | 'far' | null;
}

export function gearContacts(entity: EntityRecord, entities: Entities): GearContact[] {
  const gear = gearOf(entity);
  return coplanarGears(entity, entities).flatMap(({ other, size, distance }) => {
    const gap = distance - pitchRadius(gear!) - pitchRadius(size);
    if (gap >= gear!.module + size.module) return [];
    const isFar = Math.abs(gap) >= TOLERANCE * size.module;
    const flaw = !sameTeeth(gear!, size) ? 'teeth' : !isFar ? null : gap < 0 ? 'near' : 'far';
    const ratio = pitchRadius(gear!) / pitchRadius(size);
    return [{ other, turns: gearsMesh(entity, other), ratio, flaw }];
  });
}

/** Hace que encaje bien con otro al que toca; null si no es posible. */
export function fitGear(
  world: WorldDocument,
  id: EntityId,
  otherId: EntityId,
): WorldDocument | null {
  const [entity, other] = [world.entities[id], world.entities[otherId]];
  const [gear, size] = [entity && gearOf(entity), other && gearOf(other)];
  if (!gear || !size) return null;
  // En un mismo bastidor la distancia no puede cambiar: se llena con dientes.
  const canMove = rootOf(world, id) !== rootOf(world, otherId);
  const distance = Math.hypot(...offsetBetween(other!, entity!).radial);
  const radius = canMove ? pitchRadius(gear) : distance - pitchRadius(size);
  const fitted = withTeeth(entity!, size.module, (2 * radius) / size.module);
  if (!fitted) return null;
  const changed = withEntities(world, [canMove ? fitted : meshWith(fitted, other!, false)]);
  const pairs = meshedPairs(Object.values(world.entities));
  return canMove ? remesh(world, changed, [[id, otherId], ...pairs], id) : changed;
}
