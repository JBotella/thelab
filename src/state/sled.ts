import { withFragment } from '@/editor/fragment';
import * as history from '@/editor/history';
import { carryTo, isSled, seatAt } from '@/editor/onRail';
import { fitsRail, railNear, RAILS, SLED_START, type Rail } from '@/entities/mechanics/sled';
import type { EntityId, EntityRecord } from '@/entities/types';
import { createSled, loadRockets, roomFor } from '@/experiments/sled';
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
  say('Vagoneta en la salida, con los cohetes llenos.');
}

/** Pone un cohete más, igual que el último, o quita uno, en la que espera en la salida. */
export function changeRockets(runtime: GameRuntime, rail: Rail, change: 1 | -1): void {
  const nearest = onTrack(runtime, rail).at(-1);
  if (!nearest || nearest.z > SLED_START + LONG)
    return say('No hay ninguna vagoneta en la salida: ponla con el botón VAGONETA.');
  if (runtime.sledOf(nearest.sled.id)?.state === 'running')
    return say('Está en marcha: recógela antes.');
  const { sled } = nearest;
  const { world } = useWorldStore.getState();
  const old = (mechanismOf(sled.id, world)?.entities ?? []).filter(
    ({ type }) => type === 'motor.rocket',
  );
  const extra =
    old.at(-1)?.params ?? createSled(sled.transform, 1, rail.rocket).entities[1]!.params;
  const all = old.map(({ params }) => params);
  const next = change === 1 ? [...all, extra] : all.slice(0, -1);
  if (next.length === all.length) return say('Ya no le queda ningún cohete.');
  const most = roomFor(sled, Math.max(0, ...next.map(({ radius }) => radius!)));
  if (next.length > most) return say(`No caben más: lleva ${all.length} cohetes de ese grosor.`);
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
  say(`Lleva ${next.length} ${next.length === 1 ? 'cohete' : 'cohetes'}.`);
}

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
    say('No lleva cohetes con combustible: ponle uno, o recógela si ya los ha gastado.');
}
