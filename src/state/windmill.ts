import { compose, dot, inverse, quatAround, rotate, type Vec3 } from '@/core/math';
import { toWorld } from '@/systems/electricity/terminals';
import { getPart } from '@/entities/registry';
import { rulesOf } from '@/entities/simulation';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { windShare } from '@/game/level/zones';
import { buildAssemblies } from '@/systems/mechanics/assemblies';
import { mechanismOf } from '@/systems/mechanics/mechanisms';
import { STARTS } from '@/systems/mechanics/Turbine';
import { windOf } from '@/systems/mechanics/wind';
import { DOORWAY } from '@/game/level/dimensions';

/** Parte del viento que han de coger de frente para que merezca la pena. */
const FACING = 0.8;

export interface WindFlaw {
  readonly text: string;
  /** Se arregla girando el mecanismo entero. */
  readonly turns?: true;
}

const isBlades = ({ type, params }: EntityRecord) => getPart(type).blades?.(params) !== undefined;
const axisOf = ({ transform }: EntityRecord): Vec3 => rotate(transform.rotation, [0, 1, 0]);
const windAxis = windOf(1);

/** Las aspas del mecanismo de una pieza. */
export function bladesOf(piece: EntityRecord, world: WorldDocument): EntityRecord | null {
  return mechanismOf(piece.id, world)?.entities.find(isBlades) ?? null;
}

/** Por qué ahí no hay viento que aproveche; null si lo hay. */
function calmAt(point: Vec3, world: WorldDocument, doorOpen: boolean): WindFlaw | null {
  const { air, wind } = rulesOf(world.simulation);
  if (air === 0) return { text: 'No hay aire, así que tampoco viento.' };
  if (wind === 0) return { text: 'No hay viento: súbelo en «Clima y luces».' };
  if (windShare(point, doorOpen ? DOORWAY.height : 0) < 0.1)
    return {
      text: 'Aquí dentro no llega el viento. Llévalo al patio, o delante de la persiana abierta.',
    };
  return null;
}

/** Por qué no da corriente un aerogenerador; null si va bien. */
export function turbineFlaw(
  piece: EntityRecord,
  world: WorldDocument,
  doorOpen: boolean,
): WindFlaw | null {
  const { hub } = getPart(piece.type).turbine!(piece.params);
  const calm = calmAt(toWorld(piece.transform, hub), world, doorOpen);
  if (calm) return calm;
  const { wind } = rulesOf(world.simulation);
  if (wind < STARTS) return { text: `Con tan poco viento no arranca: hacen falta ${STARTS} m/s.` };
  const links = mechanismOf(piece.id, world)!.connections;
  if (!links.some(({ kind, a, b }) => kind === 'wire' && (a === piece.id || b === piece.id)))
    return {
      text: 'Gira, pero no alimenta nada. Une su + y su − con dos cables a una bombilla o a una batería.',
    };
  return null;
}

/** Lo que avisar al poner en marcha algo que mueve el viento. */
export function windWarning(piece: EntityRecord, world: WorldDocument, doorOpen: boolean) {
  const { entities } = mechanismOf(piece.id, world)!;
  const turbine = entities.find(({ type }) => getPart(type).turbine);
  const blades = bladesOf(piece, world);
  const flaw = turbine
    ? turbineFlaw(turbine, world, doorOpen)
    : blades && windFlaw(blades, world, doorOpen);
  return flaw && `${(turbine ?? blades)!.name}: ${flaw.text}`;
}

/** Por qué esas aspas no giran con el viento, lo primero que haya que arreglar; null si girarán. */
export function windFlaw(
  blades: EntityRecord,
  world: WorldDocument,
  doorOpen: boolean,
): WindFlaw | null {
  const { entities, connections } = mechanismOf(blades.id, world)!;
  const links = Object.fromEntries(connections.map((link) => [link.id, link]));
  const own = buildAssemblies({
    entities: Object.fromEntries(entities.map((entity) => [entity.id, entity])),
    connections: links,
  }).find((group) => group.entities.includes(blades))!;
  const fixed = own.entities.find(({ anchored }) => anchored);
  if (fixed)
    return {
      text:
        fixed === blades
          ? 'Están fijas a su sitio, y así no giran. Quítalas y móntalas en la punta del eje de un motor.'
          : `Están unidas a «${fixed.name}», que está fijo a su sitio, y así no giran. Móntalas en la punta del eje de un motor.`,
    };
  const ids = new Set(own.entities.map(({ id }) => id));
  const isHung = connections.some(
    ({ kind, a, b }) => kind === 'hinge' && b !== null && ids.has(a) !== ids.has(b),
  );
  if (!isHung)
    return { text: 'Nada las sujeta y se caerían. Móntalas en la punta del eje de un motor.' };
  if (Math.abs(dot(axisOf(blades), windAxis)) < FACING)
    return {
      text: 'No miran al viento, que sopla del patio hacia la nave, como marca la manga.',
      turns: true,
    };
  const calm = calmAt(blades.transform.position, world, doorOpen);
  if (calm) return calm;
  const motor = entities.find(({ type, params }) => {
    const part = getPart(type);
    return part.drive !== undefined && part.electrical?.(params).ports.length;
  });
  const isWired = connections.some(
    ({ kind, a, b }) => kind === 'wire' && (a === motor?.id || b === motor?.id),
  );
  if (motor && !isWired)
    return {
      text: `«${motor.name}» no tiene cables, así que gira solo, como un ventilador. Para que dé corriente, únelo con dos cables a una bombilla.`,
    };
  return null;
}

/** Todo el mecanismo, girado en su sitio hasta que las aspas miren al viento. */
export function facingWind(blades: EntityRecord, world: WorldDocument): EntityRecord[] {
  const { entities } = mechanismOf(blades.id, world)!;
  const [x, , z] = axisOf(blades);
  const [wx, , wz] = windAxis;
  // Lo que miran hacia donde viene.
  const turn = Math.atan2(-wx, -wz) - Math.atan2(x, z);
  const lowest = entities.reduce((a, b) =>
    b.transform.position[1] < a.transform.position[1] ? b : a,
  );
  const base = (entities.find(({ anchored }) => anchored) ?? lowest).transform.position;
  const from = { position: base, rotation: [0, 0, 0, 1] as const };
  const to = { position: base, rotation: quatAround([0, 1, 0], turn) };
  return entities.map((entity) => ({
    ...entity,
    transform: compose(to, compose(inverse(from), entity.transform)),
  }));
}
