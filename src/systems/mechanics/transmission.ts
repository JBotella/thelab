import { outerRadius, pitchRadius, rootRadius } from '@/core/gear';
import { cross, dot, rotate, scale, subtract, type Vec3 } from '@/core/math';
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
  readonly radius: number;
}

/** Dos ruedas cuyos bordes llevan la misma velocidad: por los dientes o por una correa. */
export interface Coupling {
  readonly a: Spinner;
  readonly b: Spinner;
  /** Eje común, unitario y en el mundo. */
  readonly axis: Vec3;
  /** -1: giran en sentidos opuestos (engranajes). 1: en el mismo (correa). */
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

  const couple = (a: EntityRecord, b: EntityRecord, belt: ConnectionId | null): Coupling | null => {
    const [carriersA, carriersB] = [carriersOf(a), carriersOf(b)];
    if (carriersA.length === 0 || carriersB.length === 0) return null;
    // Si un mismo conjunto sostiene los dos ejes, el giro se mide respecto a él. Es lo que
    // hace funcionar un tren planetario, donde ese conjunto también se mueve.
    const shared = carriersA.find((carrier) => carriersB.includes(carrier));
    const spinner = (wheel: EntityRecord, carrier: AssemblyIndex): Spinner => ({
      wheel: wheel.id,
      body: indexOf.get(wheel.id)!,
      carrier,
      carrierPivot: pivotOf(carrier, up(a)),
      center: wheel.transform.position,
      radius: radiusOf(rotorOf(wheel)!),
    });
    return {
      a: spinner(a, shared ?? carriersA[0]!),
      b: spinner(b, shared ?? carriersB[0]!),
      axis: up(a),
      sense: belt === null ? -1 : 1,
      belt,
    };
  };

  const gears = Object.values(entities).filter((entity) => rotorOf(entity)?.kind === 'gear');
  const meshes = gears.flatMap((a, i) =>
    gears.slice(i + 1).flatMap((b) => (gearsMesh(a, b) ? (couple(a, b, null) ?? []) : [])),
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
