import { getEntityMass } from '@/entities/mass';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { Column, Source } from '@/systems/notebook/types';

interface Measurable {
  readonly key: string;
  readonly label: string;
  readonly unit: string;
  readonly read: () => number | null;
}

/** Lo que mide un instrumento: lo que sale en su pantalla. */
function shownBy(runtime: GameRuntime, { id }: EntityRecord): Measurable[] {
  const quantities = runtime.gaugeOf(id)?.quantities ?? [];
  const meter = runtime.meterOf(id);
  return [
    ...quantities.map(({ key, label, unit, value }) => ({
      key: `gauge:${key}`,
      label,
      unit,
      read: () => value,
    })),
    ...(meter
      ? [{ key: 'celsius', label: 'Temperatura', unit: '°C', read: () => meter.celsius }]
      : []),
  ];
}

/** Lo que se puede saber de cualquier pieza sin instrumentos. */
function knownOf(runtime: GameRuntime, entity: EntityRecord): Measurable[] {
  const { id, type, params, transform } = entity;
  const electric = runtime.readingOf(id);
  return [
    { key: 'mass', label: 'Masa', unit: 'kg', read: () => getEntityMass(entity) },
    {
      key: 'height',
      label: 'Altura',
      unit: 'm',
      read: () => (runtime.poseOf(id) ?? transform).position[1],
    },
    { key: 'speed', label: 'Velocidad', unit: 'm/s', read: () => runtime.motionOf(id).speed },
    { key: 'spin', label: 'Giro', unit: 'rad/s', read: () => runtime.motionOf(id).spin },
    ...(electric
      ? [
          { key: 'voltage', label: 'Tensión', unit: 'V', read: () => electric.voltage },
          { key: 'current', label: 'Corriente', unit: 'A', read: () => electric.current },
        ]
      : []),
    ...getPart(type)
      .params.filter(({ options }) => !options)
      .map(({ key, label, unit }) => ({
        key: `param:${key}`,
        label,
        unit,
        read: () => params[key] ?? null,
      })),
  ];
}

export const isInstrument = ({ type }: Pick<EntityRecord, 'type'>): boolean =>
  getPart(type).apparatus !== undefined || getPart(type).meter !== undefined;

const columnsOf = (entity: EntityRecord, all: readonly Measurable[]): Column[] =>
  all.map(({ key, label, unit }) => ({
    source: { kind: 'piece', id: entity.id, key },
    label: `${label} · ${entity.name}`,
    unit,
  }));

/** Columnas entre las que elegir: los instrumentos, y todo lo de las piezas seleccionadas. */
export function columnsFor(
  runtime: GameRuntime,
  entities: readonly EntityRecord[],
  selected: readonly EntityRecord[],
): Column[] {
  return [
    ...entities
      .filter(isInstrument)
      .flatMap((entity) => columnsOf(entity, shownBy(runtime, entity))),
    ...selected.flatMap((entity) => columnsOf(entity, knownOf(runtime, entity))),
  ];
}

export function readSource(
  runtime: GameRuntime,
  entities: Readonly<Record<string, EntityRecord>>,
  source: Source,
  typed: number | null,
): number | null {
  if (source.kind === 'time') return runtime.elapsed;
  if (source.kind === 'hand') return typed;
  const entity = entities[source.id];
  if (!entity) return null;
  const all = [...shownBy(runtime, entity), ...knownOf(runtime, entity)];
  return all.find(({ key }) => key === source.key)?.read() ?? null;
}
