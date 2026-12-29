import { withFragment } from '@/editor/fragment';
import * as history from '@/editor/history';
import { carryTo, isSled, seatAt } from '@/editor/onRail';
import { fitsRail, RAIL, RAIL_END, SLED_START } from '@/entities/mechanics/sled';
import type { EntityId, EntityRecord } from '@/entities/types';
import { createSled } from '@/experiments/sled';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { mechanismOf } from '@/systems/mechanics/mechanisms';
import { toggleRunning } from './editorActions';
import { useSessionStore } from './sessionStore';
import { useWorldStore } from './worldStore';

const say = (notice: string) => useSessionStore.setState({ notice });
/** m de lo que ocupa una vagoneta en la vía. */
const LONG = 3.2;

/** Las vagonetas que están en la vía, donde se ven, de la más lejana a la más cercana a la salida. */
function onTrack(runtime: GameRuntime): { sled: EntityRecord; z: number }[] {
  return Object.values(useWorldStore.getState().world.entities)
    .filter((piece) => isSled(piece) && fitsRail(piece.params.size!))
    .map((sled) => ({ sled, at: (runtime.poseOf(sled.id) ?? sled.transform).position }))
    .filter(({ at: [x, , z] }) => Math.abs(x - RAIL.x) < 1 && z > RAIL.from && z < RAIL_END)
    .map(({ sled, at }) => ({ sled, z: at[2] }))
    .sort((a, b) => b.z - a.z);
}

/** La apaga y la deja en la salida como se construyó: entera y con los cohetes llenos. */
function takeBack(id: EntityId): void {
  useWorldStore.setState((state) => {
    const { world } = state;
    const sled = world.entities[id]!;
    const pieces = mechanismOf(id, world)?.entities ?? [sled];
    const ids = new Set(pieces.map((piece) => piece.id));
    const seat = seatAt(sled.params.size!, SLED_START);
    const moved = carryTo(pieces, sled.transform, seat);
    const running = world.running.filter((one) => !ids.has(one));
    return history.commit(state, { ...history.withEntities(world, moved), running });
  });
}

/** Trae a la salida la vagoneta que esté más lejos; si no hay ninguna, pone una ya montada. */
export function collectSled(runtime: GameRuntime): void {
  const all = onTrack(runtime);
  const { driving } = runtime;
  if (driving !== null && !all.some(({ sled }) => sled.id === driving)) {
    return say('No está en la vía: al construir, suéltala encima de los raíles y encaja sola.');
  }
  // Montado, la propia; si no, la que esté más lejos.
  const farthest = all.find(({ sled }) => sled.id === driving) ?? all[0];
  if (!farthest) {
    const { entities, connections } = createSled(seatAt(createSled.size, SLED_START));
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
  takeBack(id);
  // Quien va montado vuelve con ella.
  if (isAboard) {
    toggleRunning(id);
    runtime.board(id);
  }
  say('Vagoneta en la salida, con los cohetes llenos.');
}

/** Enciende los cohetes de la que esté más cerca de la salida, sin nadie dentro. */
export function launchSled(runtime: GameRuntime): void {
  const nearest = onTrack(runtime).at(-1);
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
