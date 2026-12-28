import { add, compose, IDENTITY, scale, toLocal, type Vec3 } from '@/core/math';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord, WorldDocument } from '@/entities/types';
import { Orrery, tablesOf, type AstroReading } from '@/systems/astronomy/Orrery';
import { AU, DAY, YEAR } from '@/systems/astronomy/Orbits';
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

const nameOf = (id: EntityId | null) =>
  (id && useWorldStore.getState().world.entities[id]?.name) || 'otro astro';

/** Lo que se cuenta de un astro, para leerlo. */
export function describeAstro({ state, around, orbit }: AstroReading): [string, string][] {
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
    ['Excentricidad', eccentricity.toLocaleString('es', { maximumFractionDigits: 3 })],
  ];
}
