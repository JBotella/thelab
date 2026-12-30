import { withFragment } from '@/editor/fragment';
import * as history from '@/editor/history';
import { carryTo, isSled, seatAt } from '@/editor/onRail';
import { fitsRail, railNear, RAILS, SLED_START, type Rail } from '@/entities/mechanics/sled';
import type { EntityId, EntityRecord } from '@/entities/types';
import {
  createSled,
  JET_TYPE,
  loadRockets,
  ROCKET_TYPE,
  roomFor,
  type Thruster,
} from '@/experiments/sled';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { mechanismOf } from '@/systems/mechanics/mechanisms';
import { toggleRunning } from './editorActions';
import { useSessionStore } from './sessionStore';
import { useWorldStore } from './worldStore';

const say = (notice: string) => useSessionStore.setState({ notice });
/** m de lo que ocupa una vagoneta en la vía. */
const LONG = 3.2;

/** Las vagonetas que están en esa vía, donde se ven, de la más lejana a la más cercana a la salida. */
function onTrack(runtime: GameRuntime, rail: Rail): { sled: EntityRecord; z: number }[] {
  return Object.values(useWorldStore.getState().world.entities)
    .filter((piece) => isSled(piece) && fitsRail(piece.params.size!))
    .map((sled) => ({ sled, at: (runtime.poseOf(sled.id) ?? sled.transform).position }))
    .filter(({ at }) => railNear(at, 1) === rail)
    .map(({ sled, at }) => ({ sled, z: at[2] }))
    .sort((a, b) => b.z - a.z);
}

/** La apaga y la deja en la salida como se construyó: entera y con los cohetes llenos. */
function takeBack(id: EntityId, rail: Rail): void {
  useWorldStore.setState((state) => {
    const { world } = state;
    const sled = world.entities[id]!;
    const pieces = mechanismOf(id, world)?.entities ?? [sled];
    const ids = new Set(pieces.map((piece) => piece.id));
    const seat = seatAt(sled.params.size!, SLED_START, rail);
    const moved = carryTo(pieces, sled.transform, seat);
    const running = world.running.filter((one) => !ids.has(one));
    return history.commit(state, { ...history.withEntities(world, moved), running });
  });
}

/**
 * Trae a la salida la vagoneta que esté más lejos en esa vía; si no hay ninguna, pone una ya
 * montada. Montado, la propia, en la suya.
 */
export function collectSled(runtime: GameRuntime, chosen: Rail = RAILS[0]): void {
  const { driving } = runtime;
  const own = driving === null ? null : railNear(runtime.poseOf(driving)!.position, 1);
  const rail = own ?? chosen;
  const all = onTrack(runtime, rail);
  if (driving !== null && !all.some(({ sled }) => sled.id === driving)) {
    return say('No está en la vía: al construir, suéltala encima de los raíles y encaja sola.');
  }
  // Montado, la propia; si no, la que esté más lejos.
  const farthest = all.find(({ sled }) => sled.id === driving) ?? all[0];
  if (!farthest) {
    const { entities, connections } = createSled(
      seatAt(createSled.size, SLED_START, rail),
      2,
      rail.rocket,
    );
    if (runtime.overlapOf(entities, connections))
      return say('Hay algo en la salida: apártalo antes.');
    useWorldStore.setState((state) =>
      history.commit(
        state,
        withFragment(state.world, { entities, connections, controls: {}, programs: {} }),
      ),
    );
    return say('Vagoneta lista, con dos cohetes. Mírala y pulsa E para montar, o lánzala sola.');
  }
  const others = all.filter((one) => one !== farthest);
  const blocked = others.some(({ z }) => Math.abs(z - SLED_START) < LONG);
  if (blocked) return say('Ya hay otra vagoneta en la salida: apártala antes.');
  const { id } = farthest.sled;
  const isAboard = runtime.driving === id;
  if (isAboard) runtime.leaveVehicle();
  takeBack(id, rail);
  // Quien va montado vuelve con ella.
  if (isAboard) {
    toggleRunning(id);
    runtime.board(id);
  }
  say('Vagoneta en la salida, con los motores llenos.');
}

const NAMES: Readonly<Record<string, readonly [string, string]>> = {
  [ROCKET_TYPE]: ['cohete', 'cohetes'],
  [JET_TYPE]: ['reactor', 'reactores'],
};
/** «2 cohetes». */
function countOf(all: readonly Thruster[]): string {
  const types = new Set(all.map(({ type }) => type));
  const [one, many] = types.size === 1 ? NAMES[all[0]!.type]! : ['motor', 'motores'];
  return `${all.length} ${all.length === 1 ? one : many}`;
}

/** Los de serie de esa vía. */
const stockOf = (rail: Rail, type: string): Thruster =>
  createSled(
    seatAt(createSled.size, SLED_START, rail),
    1,
    rail[type === JET_TYPE ? 'jet' : 'rocket'],
    type,
  ).entities[1]!;

/** Cambia los motores de la que espera en la salida, y la deja con todos llenos. */
function refit(
  runtime: GameRuntime,
  rail: Rail,
  choose: (old: readonly Thruster[]) => readonly Thruster[],
): void {
  const nearest = onTrack(runtime, rail).at(-1);
  if (!nearest || nearest.z > SLED_START + LONG)
    return say('No hay ninguna vagoneta en la salida: ponla con el botón VAGONETA.');
  if (runtime.sledOf(nearest.sled.id)?.state === 'running')
    return say('Está en marcha: recógela antes.');
  const { sled } = nearest;
  const { world } = useWorldStore.getState();
  const old = (mechanismOf(sled.id, world)?.entities ?? []).filter(({ type }) => type in NAMES);
  const next = choose(old);
  if (next.length === 0 && old.length === 0) return say('Ya no le queda ningún motor.');
  const most = roomFor(sled, Math.max(0, ...next.map(({ params }) => params.radius!)));
  if (next.length > most) return say(`No caben más: lleva ${countOf(old)} de ese grosor.`);
  // Vuelve parada a la salida, y con todos llenos.
  takeBack(sled.id, rail);
  useWorldStore.setState((state) => {
    const bare = history.withoutEntities(
      state.world,
      old.map(({ id }) => id),
    );
    const load = loadRockets(bare.entities[sled.id]!, next);
    return history.commit(state, withFragment(bare, { ...load, controls: {}, programs: {} }));
  });
  say(next.length === 0 ? 'Ya no lleva motores.' : `Lleva ${countOf(next)}.`);
}

/** Pone un motor más, igual que el último, o quita uno. */
export const changeRockets = (runtime: GameRuntime, rail: Rail, change: 1 | -1): void =>
  refit(runtime, rail, (old) =>
    change === 1 ? [...old, old.at(-1) ?? stockOf(rail, ROCKET_TYPE)] : old.slice(0, -1),
  );

/** Cambia los cohetes por motores a reacción, o al revés; los que quepan. */
export const swapEngines = (runtime: GameRuntime, rail: Rail): void =>
  refit(runtime, rail, (old) => {
    const type = old.some((one) => one.type === ROCKET_TYPE) ? JET_TYPE : ROCKET_TYPE;
    const nearest = onTrack(runtime, rail).at(-1)!;
    const one = stockOf(rail, type);
    const most = roomFor(nearest.sled, one.params.radius!);
    return Array<Thruster>(Math.min(most, Math.max(1, old.length))).fill(one);
  });

/** Enciende los cohetes de la que esté más cerca de la salida, sin nadie dentro. */
export function launchSled(runtime: GameRuntime, rail: Rail = RAILS[0]): void {
  const nearest = onTrack(runtime, rail).at(-1);
  if (!nearest) return say('No hay ninguna vagoneta en la vía: ponla con el otro botón.');
  const { id } = nearest.sled;
  if (nearest.z > SLED_START + 60)
    return say('La vagoneta está lejos: recógela con el otro botón.');
  if (!mechanismOf(id, useWorldStore.getState().world)?.live) toggleRunning(id);
  if (!runtime.sledOf(id))
    return say('Está fijada a su sitio: suéltala en el inspector para lanzarla.');
  if (!runtime.launch(id))
    return say('No lleva cohetes con combustible: ponle uno, o recógela si ya los ha gastado.');
  if (runtime.driving === null) useSessionStore.setState({ chasing: id });
}

/** Vagoneta que se sigue desde fuera: solo a pie, y si todavía está. */
export function chasedBy(runtime: GameRuntime): EntityId | null {
  const chasing = useSessionStore.getState().chasing as EntityId | null;
  return chasing !== null && runtime.driving === null && runtime.sledOf(chasing) ? chasing : null;
}

/** La vista vuelve al jugador, que no se ha movido. */
export const endChase = () => useSessionStore.setState({ chasing: null });

/** Trae a la salida la que se está viendo desde fuera. */
export function bringBack(runtime: GameRuntime): void {
  const id = chasedBy(runtime);
  const rail = id === null ? null : railNear(runtime.poseOf(id)!.position, 1);
  endChase();
  if (rail) collectSled(runtime, rail);
}
