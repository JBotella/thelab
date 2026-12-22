import { outerRadius, pitchRadius, rootRadius } from '@/core/gear';
import { add, cross, dot, rotate, scale, subtract, type Vec3 } from '@/core/math';
import { connectionFrame, type ConnectionId, type ConnectionRecord } from '@/entities/connections';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord, Rotor, WorldDocument } from '@/entities/types';
import type { Assembly } from './assemblies';

/** Conjunto de piezas en la simulación; GROUND reúne todo lo que no se mueve. */
export type AssemblyIndex = number;
export const GROUND: AssemblyIndex = -1;

/** Rueda de una transmisión: gira con `body` respecto a `carrier`, que sostiene su eje. */
export interface Spinner {
  readonly wheel: EntityId;
  readonly body: AssemblyIndex;
  readonly carrier: AssemblyIndex;
  /** Punto sobre el que gira el propio soporte, si también está sujeto a un eje paralelo. */
  readonly carrierPivot: Vec3 | null;
  /** Punto del eje de giro, en el mundo. */
  readonly center: Vec3;
  /** Eje de giro, unitario y en el mundo. */
  readonly axis: Vec3;
  readonly radius: number;
}

/** Dos ruedas cuyos bordes llevan la misma velocidad: por los dientes o por una correa. */
export interface Coupling {
  readonly a: Spinner;
  readonly b: Spinner;
  /** Eje de `a`, unitario y en el mundo. El de `b` es el mismo salvo en los cónicos. */
  readonly axis: Vec3;
  /**
   * Cómo giran, cada una alrededor de su eje. -1: en sentidos opuestos (engranajes). 1: en el
   * mismo (correa).
   */
  readonly sense: 1 | -1;
  /** La correa que las une; null si engranan. */
  readonly belt: ConnectionId | null;
}

const PARALLEL = 0.999;

const up = (entity: EntityRecord) => rotate(entity.transform.rotation, [0, 1, 0]);

export const rotorOf = ({ type, params }: EntityRecord): Rotor | null =>
  getPart(type).rotor?.(params) ?? null;

export const areParallel = (a: EntityRecord, b: EntityRecord) =>
  Math.abs(dot(up(a), up(b))) > PARALLEL;

/** Vector entre dos ruedas paralelas, separado en el plano de giro y a lo largo del eje. */
export function offsetBetween(a: EntityRecord, b: EntityRecord): { radial: Vec3; axial: number } {
  const axis = up(a);
  const offset = subtract(b.transform.position, a.transform.position);
  const axial = dot(offset, axis);
  return { radial: subtract(offset, scale(axis, axial)), axial };
}

/**
 * Los dientes de dos engranajes paralelos se tocan: coinciden en parte de su grosor, llegan el uno al
 * otro y sus discos no se pisan. Basta con eso para que se muevan, aunque no encajen bien.
 */
export function gearsMesh(a: EntityRecord, b: EntityRecord): boolean {
  const [ra, rb] = [rotorOf(a), rotorOf(b)];
  if (ra?.kind !== 'gear' || rb?.kind !== 'gear' || !areParallel(a, b)) return false;
  const { radial, axial } = offsetBetween(a, b);
  const distance = Math.hypot(...radial);
  return (
    Math.abs(axial) < (ra.height + rb.height) / 2 &&
    distance < outerRadius(ra) + outerRadius(rb) &&
    distance > rootRadius(ra) + rootRadius(rb)
  );
}

const radiusOf = (rotor: Rotor) => (rotor.kind === 'gear' ? pitchRadius(rotor) : rotor.radius);

/** Por debajo, dos ejes son perpendiculares: el coseno del ángulo que forman. */
const SQUARE = 0.05;
const CONTACT_SAMPLES = 72;

/**
 * Dónde se tocan dos engranajes cónicos con los ejes en ángulo recto, y en qué sentido giran: los
 * círculos donde tocan los dientes de cada uno tienen que pasar por un mismo punto. null si no engranan.
 */
export function bevelContact(
  a: EntityRecord,
  b: EntityRecord,
): { point: Vec3; sense: 1 | -1 } | null {
  const found = bevelGap(a, b);
  // Separados, hasta lo que alcanzan los dientes; metidos el uno en el otro, mucho menos.
  if (!found || found.gap > found.tolerance || found.gap < -found.tolerance / 2) return null;
  const { point } = found;
  const [na, nb] = [up(a), up(b)];
  const [ca, cb] = [a.transform.position, b.transform.position];
  const tangent = (axis: Vec3, center: Vec3) => {
    const t = cross(axis, subtract(point, center));
    return scale(t, 1 / Math.max(Math.hypot(...t), 1e-9));
  };
  const along = dot(tangent(na, ca), tangent(nb, cb));
  // Si los bordes no van en la misma línea, se rozan pero no se empujan.
  if (Math.abs(along) < 0.5) return null;
  return { point, sense: along > 0 ? 1 : -1 };
}

/** Alturas a las que se recorre la cara dentada de un cónico, además de alrededor. */
const FACE_SAMPLES = 7;

/**
 * Cuánto separa a dos cónicos en ángulo recto: la distancia entre sus conos primitivos, que son
 * donde se tocan los dientes. Negativa si uno se mete en el otro. Engranan bien si los conos se
 * tocan sin cruzarse, a lo largo de una línea. También el punto donde más se acercan y lo que se
 * admite. null si no son dos cónicos perpendiculares, o si la cara de uno no llega a la del otro.
 */
export function bevelGap(
  a: EntityRecord,
  b: EntityRecord,
): { gap: number; point: Vec3; tolerance: number } | null {
  const [ra, rb] = [rotorOf(a), rotorOf(b)];
  if (ra?.kind !== 'bevel' || rb?.kind !== 'bevel') return null;
  if (Math.abs(dot(up(a), up(b))) > SQUARE) return null;
  // De la cara de cada uno al cono del otro: las franjas dentadas son estrechas, y desde un solo
  // lado se vería solo parte de lo que se cruzan.
  const found = [faceToCone(a, ra, b, rb), faceToCone(b, rb, a, ra)].filter(
    (side) => side !== null,
  );
  if (found.length === 0) return null;
  const best = found.reduce((x, y) => (y.gap < x.gap ? y : x));
  // Lo que encajan los dientes, más media muestra de margen.
  const tolerance = Math.max(ra.module, rb.module) * 0.8 + (Math.PI * ra.radius) / CONTACT_SAMPLES;
  return { ...best, tolerance };
}

type Bevel = Extract<Rotor, { kind: 'bevel' }>;

/** Lo que más se acerca la franja dentada de `a` al cono primitivo de `b`, con signo. */
function faceToCone(
  a: EntityRecord,
  ra: Bevel,
  b: EntityRecord,
  rb: Bevel,
): { gap: number; point: Vec3 } | null {
  const [na, nb] = [up(a), up(b)];
  const [ca, cb] = [a.transform.position, b.transform.position];
  // Dos direcciones perpendiculares al eje de `a`, para recorrer su cono.
  const side = Math.abs(na[0]) < 0.9 ? cross(na, [1, 0, 0]) : cross(na, [0, 1, 0]);
  const u = scale(side, 1 / Math.hypot(...side));
  const v = cross(na, u);
  const slant = Math.hypot(1, rb.slope);
  let best: { gap: number; point: Vec3 } | null = null;
  for (let j = 0; j < FACE_SAMPLES; j++) {
    const height = (j / (FACE_SAMPLES - 1) - 0.5) * ra.height;
    const radius = ra.radius - ra.slope * height;
    const center = add(ca, scale(na, ra.faceY));
    for (let i = 0; i < CONTACT_SAMPLES; i++) {
      const angle = (i / CONTACT_SAMPLES) * 2 * Math.PI;
      const around = add(scale(u, Math.cos(angle) * radius), scale(v, Math.sin(angle) * radius));
      const point = add(center, add(scale(na, height), around));
      const offset = subtract(point, cb);
      const along = dot(offset, nb) - rb.faceY;
      // Solo cuenta lo que queda frente a la cara dentada del otro.
      if (Math.abs(along) > rb.height / 2) continue;
      const flat = Math.hypot(...subtract(offset, scale(nb, along + rb.faceY)));
      const gap = (flat - (rb.radius - rb.slope * along)) / slant;
      if (!best || gap < best.gap) best = { gap, point };
    }
  }
  return best;
}

/** Dos engranajes que se mueven el uno al otro: rectos y paralelos, o cónicos en ángulo recto. */
export const engaged = (a: EntityRecord, b: EntityRecord) =>
  gearsMesh(a, b) || bevelContact(a, b) !== null;

const isToothed = (entity: EntityRecord) => {
  const kind = rotorOf(entity)?.kind;
  return kind === 'gear' || kind === 'bevel';
};

export function findCouplings(
  { entities, connections }: Pick<WorldDocument, 'entities' | 'connections'>,
  assemblies: readonly Assembly[],
): Coupling[] {
  const indexOf = new Map<EntityId, AssemblyIndex>();
  assemblies.forEach((assembly, index) => {
    for (const { id } of assembly.entities) indexOf.set(id, assembly.fixed ? GROUND : index);
  });
  const links = Object.values(connections);

  /** Conjuntos respecto a los que una rueda puede girar sobre su propio eje. */
  const carriersOf = (wheel: EntityRecord): AssemblyIndex[] => {
    const body = indexOf.get(wheel.id)!;
    return links.flatMap((link) => {
      if (link.kind !== 'hinge') return [];
      const [a, b] = [indexOf.get(link.a)!, link.b === null ? GROUND : indexOf.get(link.b)!];
      if (a === b || (a !== body && b !== body)) return [];
      return isCoaxial(link, entities[link.a]!, wheel) ? [a === body ? b : a] : [];
    });
  };

  const pivotOf = (carrier: AssemblyIndex, axis: Vec3): Vec3 | null => {
    if (carrier === GROUND) return null;
    for (const link of links) {
      if (link.kind !== 'hinge') continue;
      const [a, b] = [indexOf.get(link.a)!, link.b === null ? GROUND : indexOf.get(link.b)!];
      if (!(a === carrier && b === GROUND) && !(b === carrier && a === GROUND)) continue;
      const frame = connectionFrame(link, entities[link.a]!);
      if (Math.abs(dot(frame.axis, axis)) > PARALLEL) return frame.anchor;
    }
    return null;
  };

  const couple = (
    a: EntityRecord,
    b: EntityRecord,
    belt: ConnectionId | null,
    sense: 1 | -1 = belt === null ? -1 : 1,
    /** Cónicos: cada rueda gira sobre su propio eje. Si no, sobre el de `a`, aunque el de `b` apunte al revés. */
    ownAxes = false,
  ): Coupling | null => {
    const [carriersA, carriersB] = [carriersOf(a), carriersOf(b)];
    if (carriersA.length === 0 || carriersB.length === 0) return null;
    // Si un mismo conjunto sostiene los dos ejes, el giro se mide respecto a él. Es lo que
    // hace funcionar un tren planetario, donde ese conjunto también se mueve.
    const shared = carriersA.find((carrier) => carriersB.includes(carrier));
    const axisOf = (wheel: EntityRecord) => (ownAxes ? up(wheel) : up(a));
    const spinner = (wheel: EntityRecord, carrier: AssemblyIndex): Spinner => ({
      wheel: wheel.id,
      body: indexOf.get(wheel.id)!,
      carrier,
      carrierPivot: pivotOf(carrier, axisOf(wheel)),
      center: wheel.transform.position,
      axis: axisOf(wheel),
      radius: radiusOf(rotorOf(wheel)!),
    });
    return {
      a: spinner(a, shared ?? carriersA[0]!),
      b: spinner(b, shared ?? carriersB[0]!),
      axis: up(a),
      sense,
      belt,
    };
  };

  const gears = Object.values(entities).filter(isToothed);
  const meshes = gears.flatMap((a, i) =>
    gears.slice(i + 1).flatMap((b) => {
      if (gearsMesh(a, b)) return couple(a, b, null) ?? [];
      const bevel = bevelContact(a, b);
      return bevel ? (couple(a, b, null, bevel.sense, true) ?? []) : [];
    }),
  );
  const belts = links.flatMap((link) => {
    const [a, b] = [entities[link.a], link.b ? entities[link.b] : undefined];
    if (link.kind !== 'belt' || !a || !b || !canBelt(a, b)) return [];
    return couple(a, b, link.id) ?? [];
  });
  return [...meshes, ...belts];
}

export const canBelt = (a: EntityRecord, b: EntityRecord): boolean =>
  rotorOf(a)?.kind === 'pulley' && rotorOf(b)?.kind === 'pulley' && areParallel(a, b);

/** La bisagra gira alrededor del mismo eje que la rueda. */
export function isCoaxial(
  link: ConnectionRecord,
  owner: EntityRecord,
  wheel: EntityRecord,
): boolean {
  const { anchor, axis } = connectionFrame(link, owner);
  if (Math.abs(dot(axis, up(wheel))) < PARALLEL) return false;
  const off = cross(subtract(wheel.transform.position, anchor), axis);
  return Math.hypot(...off) < 0.01;
}
