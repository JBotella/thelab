import { add, compose, IDENTITY, scale, toLocal, type Vec3 } from '@/core/math';
import { createEntity, getPart } from '@/entities/registry';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import { Orrery, tablesOf, type AstroReading, type Phase } from '@/systems/astronomy/Orrery';
import { AU, DAY, YEAR } from '@/systems/astronomy/Orbits';
import { astrosOf, SYSTEMS, tableParamsFor } from '@/systems/astronomy/systems';
import * as history from '@/editor/history';
import { mechanismOf } from '@/systems/mechanics/mechanisms';
import { ORRERY_SPOT } from '@/game/level/astronomyRoom';
import { commitEntities } from './editorActions';
import { useSessionStore } from './sessionStore';
import { useWorldStore } from './worldStore';

const previews = new WeakMap<WorldDocument, Map<EntityId, Orrery>>();

/** La mesa de un astro tal como empezaría: para ver su órbita antes de ponerla en marcha. */
export function previewOf(world: WorldDocument, id: EntityId): Orrery | null {
  let known = previews.get(world);
  if (!known) {
    known = new Map();
    const entities = Object.values(world.entities);
    const tables = tablesOf(entities);
    for (const table of new Set(tables.values())) {
      const astros = entities.filter((astro) => tables.get(astro.id) === table);
      const orrery = new Orrery(table, astros);
      for (const astro of astros) known.set(astro.id, orrery);
    }
    previews.set(world, known);
  }
  return known.get(id) ?? null;
}

/** Pone un astro a esos m de verdad de aquel alrededor del que gira, en la misma dirección. */
export function setDistance(astro: EntityRecord, metres: number): void {
  const { world } = useWorldStore.getState();
  const orrery = previewOf(world, astro.id);
  const around = orrery?.readingOf(astro.id)?.around;
  if (!orrery || !around) return;
  if (astro.params.away) {
    commitEntities([{ ...astro, params: { ...astro.params, away: metres / 1e9 } }]);
    return;
  }
  const { table } = orrery;
  const { span, radius } = getPart(table.type).orrery!(table.params);
  const own = toLocal(table.transform, astro.transform.position);
  const center = toLocal(table.transform, world.entities[around]!.transform.position);
  const away: Vec3 = [own[0] - center[0], 0, own[2] - center[2]];
  const reach = Math.hypot(...away);
  const heading: Vec3 = reach > 0 ? scale(away, 1 / reach) : [1, 0, 0];
  const [x, , z] = add(center, scale(heading, (metres * radius) / span));
  if (Math.hypot(x, z) > radius) {
    const notice = 'Se sale de la mesa: sube antes «Del centro al borde» en la mesa.';
    return useSessionStore.setState({ notice });
  }
  const position = compose(table.transform, {
    position: [x, own[1], z],
    rotation: IDENTITY,
  }).position;
  commitEntities([{ ...astro, transform: { ...astro.transform, position } }]);
}

/** Cambia los astros de una mesa por los de un sistema de verdad. `runs`: la deja en marcha. */
export function loadSystem(index: number, table: EntityRecord, runs: boolean): void {
  const system = SYSTEMS[index]!;
  useWorldStore.setState((state) => {
    const { world } = state;
    const params = { ...table.params, ...tableParamsFor(system) };
    const changed = { ...table, params };
    const astros = astrosOf(system, table.transform, params);
    const entities = Object.values(world.entities);
    const old = [...tablesOf(entities)].flatMap(([id, on]) => (on.id === table.id ? [id] : []));
    const stops = new Set(mechanismOf(table.id, world)?.entities.map(({ id }) => id));
    const cleared = history.withoutEntities(world, old);
    const running = cleared.running.filter((id) => !stops.has(id));
    return history.commit(state, {
      ...history.withEntities(cleared, [changed, ...astros]),
      // Al ritmo del sistema, no al que llevara la mesa.
      controls: { ...cleared.controls, [table.id]: 1 },
      running: runs ? [...running, table.id] : running,
    });
  });
}

/** Desde los botones de la sala de astronomía: si no hay mesa en ella, la pone. */
export function showSystem(index: number): void {
  const { x, z, floor, radius } = ORRERY_SPOT;
  const isHere = ({ type, transform: { position } }: EntityRecord) =>
    getPart(type).orrery !== undefined &&
    Math.hypot(position[0] - x, position[2] - z) < 4 &&
    position[1] > floor;
  const { entities } = useWorldStore.getState().world;
  const height = 0.75;
  const table =
    Object.values(entities).find(isHere) ??
    createEntity('astronomy.table', {
      params: { radius, height },
      transform: { position: [x, floor + height / 2, z] },
    });
  // La de un laboratorio antiguo puede estar suelta.
  loadSystem(index, { ...table, anchored: true }, true);
  useSessionStore.setState({ notice: `${SYSTEMS[index]!.name}, en la mesa de órbitas.` });
}

const shown = (value: number, digits: number) =>
  value.toLocaleString('es', { maximumSignificantDigits: digits });

/** m, como se dicen en astronomía. */
export function formatDistance(metres: number): string {
  if (metres < 1e9) return `${shown(metres / 1e3, 4)} km`;
  if (metres < 10 * AU) return `${shown(metres / 1e9, 4)} millones de km`;
  return `${shown(metres / AU, 4)} UA`;
}

export function formatPeriod(seconds: number): string {
  if (seconds < DAY) return `${shown(seconds / 3600, 3)} horas`;
  if (seconds < 1000 * DAY) return `${shown(seconds / DAY, 4)} días`;
  return `${shown(seconds / YEAR, 4)} años`;
}

/** El nombre de una fase. */
export function describePhase({ lit, waxing }: Phase): string {
  const share = `${Math.round(lit * 100)} % iluminada`;
  if (lit < 0.03) return `nueva, ${share}`;
  if (lit > 0.97) return `llena, ${share}`;
  if (Math.abs(lit - 0.5) < 0.06) return `cuarto ${waxing ? 'creciente' : 'menguante'}`;
  return `${waxing ? 'creciente' : 'menguante'}, ${share}`;
}

const nameOf = (id: EntityId | null) =>
  (id && useWorldStore.getState().world.entities[id]?.name) || 'otro astro';

/** Lo que se cuenta de un astro, para leerlo. */
export function describeAstro({
  state,
  around,
  orbit,
  phase,
  eclipse,
  eclipses,
}: AstroReading): [string, string][] {
  if (state === 'absorbed') return [['Se ha estrellado en', nameOf(around)]];
  if (!orbit) return [['Es', 'el centro del sistema']];
  const { eccentricity, period, nearest, farthest, speed, distance } = orbit;
  const isRound = eccentricity < 0.01;
  return [
    ['Gira alrededor de', nameOf(around)],
    ['Distancia', formatDistance(distance)],
    ['Velocidad', `${shown(speed / 1000, 3)} km/s`],
    ['Una vuelta', period ? formatPeriod(period) : 'no vuelve: se escapa'],
    ...(isRound
      ? []
      : ([
          ['Lo más cerca', formatDistance(nearest)],
          ...(farthest ? [['Lo más lejos', formatDistance(farthest)]] : []),
        ] as [string, string][])),
    ...((phase ? [['Fase', describePhase(phase)]] : []) as [string, string][]),
    ...((eclipses.lunar + eclipses.solar > 0
      ? [
          ['Eclipses de luna', String(eclipses.lunar)],
          ['Eclipses de sol', String(eclipses.solar)],
        ]
      : []) as [string, string][]),
    ...((eclipse ? [['Ahora', `eclipse de ${eclipse === 'lunar' ? 'luna' : 'sol'}`]] : []) as [
      string,
      string,
    ][]),
    ['Excentricidad', eccentricity.toLocaleString('es', { maximumFractionDigits: 3 })],
  ];
}
