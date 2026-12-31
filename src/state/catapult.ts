import { create } from 'zustand';
import { createId } from '@/core/id';
import { quatFromEuler, type Quat } from '@/core/math';
import * as history from '@/editor/history';
import { getEntityMass } from '@/entities/mass';
import { createEntity } from '@/entities/registry';
import { rulesOf } from '@/entities/simulation';
import type { EntityId, EntityRecord } from '@/entities/types';
import { CATAPULT, CATAPULT_FRAME } from '@/game/level/catapult';
import type { Shot } from '@/game/runtime/Catapult';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { MaterialId } from '@/materials/catalog';
import { useSessionStore } from './sessionStore';
import { useWorldStore } from './worldStore';

/** Un tiro, y con qué ajustes. */
export interface CatapultNote extends Shot {
  readonly name: string;
  readonly kilograms: number;
  readonly weight: number;
  readonly sling: number;
  readonly release: number;
}

interface CatapultState {
  /** kg de contrapeso, m de honda y grados del gancho. */
  readonly weight: number;
  readonly sling: number;
  readonly release: number;
  /** Índice en CARGOES. */
  readonly cargo: number;
  readonly last: CatapultNote | null;
  readonly previous: CatapultNote | null;
  readonly isNear: boolean;
  /** Se ha pedido lanzar, y falta armarla. */
  readonly isDue: boolean;
}

export const useCatapult = create<CatapultState>()(() => ({
  weight: 4000,
  sling: 5,
  release: 45,
  cargo: 0,
  last: null,
  previous: null,
  isNear: false,
  isDue: false,
}));

const say = (notice: string) => useSessionStore.setState({ notice });

/** Lo que pone la catapulta empieza así: es lo que recoge al armarla otra vez. */
const MARK = 'catapulta-';

interface Cargo {
  readonly name: string;
  readonly type: string;
  readonly params: Readonly<Record<string, number>>;
  readonly materialId?: MaterialId;
  readonly rotation?: Quat;
  /** m de su centro al suelo. */
  readonly rest: number;
}
const ball = (name: string, radius: number, materialId: MaterialId): Cargo => ({
  ...{ name, type: 'primitive.sphere', params: { radius }, materialId, rest: radius },
});
export const CARGOES: readonly Cargo[] = [
  ball('Bola de piedra', 0.2, 'concrete'),
  ball('Bola de acero', 0.15, 'steel'),
  ball('Balón de corcho blanco', 0.35, 'foam'),
  {
    name: 'Maniquí',
    type: 'ballistics.dummy',
    params: { helmet: 1 },
    // Tumbado boca arriba, con los pies por delante.
    rotation: quatFromEuler(-Math.PI / 2, 0, 0),
    rest: 0.16,
  },
];

const loaded = (entities: Readonly<Record<EntityId, EntityRecord>>) =>
  Object.values(entities).filter(({ id }) => id.startsWith(MARK));

/** Baja el brazo y pone la carga en la honda. */
export function armCatapult(runtime: GameRuntime): void {
  const { weight, sling, release, cargo } = useCatapult.getState();
  const { name, type, params, materialId, rotation = [0, 0, 0, 1], rest } = CARGOES[cargo]!;
  const { world } = useWorldStore.getState();
  const gravity = -rulesOf(world.simulation).gravity[1];
  if (gravity < 0.5) return say('Sin gravedad, el contrapeso no cae.');
  const made = createEntity(type, {
    name,
    params,
    ...(materialId && { materialId }),
    anchored: true,
    transform: { position: [CATAPULT.x, rest, CATAPULT.z], rotation },
  });
  const model = {
    ...CATAPULT_FRAME,
    ...{ weight, sling, release, gravity, load: getEntityMass(made) },
  };
  const id = (MARK + createId()) as EntityId;
  runtime.catapult.arm(model, id, rest);
  const [ahead, up] = runtime.catapult.pose!.load;
  const placed: EntityRecord = {
    ...made,
    id,
    transform: { position: [CATAPULT.x, up + rest, CATAPULT.z + ahead], rotation },
  };
  useWorldStore.setState((state) => {
    const old = loaded(state.world.entities).map((one) => one.id);
    const bare = history.withoutEntities(state.world, old);
    return history.commit(state, history.withEntities(bare, [placed]));
  });
}

/** Al acercarse, ya hay algo en la honda; si se ha lanzado, se deja como está. */
export function readyCatapult(runtime: GameRuntime): void {
  if (runtime.catapult.pose || runtime.replay.isOn) return;
  if (rulesOf(useWorldStore.getState().world.simulation).gravity[1] < -0.5) armCatapult(runtime);
}

/** Suelta el contrapeso; si no está armada, la arma antes. */
export function fireCatapult(runtime: GameRuntime): void {
  const { catapult } = runtime;
  if (catapult.isBusy) return say('Espera a que caiga.');
  const { world } = useWorldStore.getState();
  const cargo = loaded(world.entities)[0];
  if (!catapult.isArmed || !cargo) {
    armCatapult(runtime);
    // Se ve un momento en la honda antes de salir.
    if (catapult.isArmed) useCatapult.setState({ isDue: true });
    return;
  }
  // Suelta: desde ahora se mueve de verdad.
  useWorldStore.setState((state) => {
    const free = { ...state.world.entities[cargo.id]!, anchored: false };
    const next = history.withEntities(state.world, [free]);
    return history.commit(state, { ...next, running: [...next.running, cargo.id] });
  });
  useCatapult.setState({ isDue: false });
  catapult.fire();
}

/** Qué ajuste cambia cada botón, y hacia dónde. */
export const CATAPULT_KNOBS = {
  lighter: ['weight', -1],
  heavier: ['weight', 1],
  shorter: ['sling', -1],
  longer: ['sling', 1],
  lower: ['release', -1],
  higher: ['release', 1],
} as const;

const clampTo = (value: number, least: number, most: number) =>
  Math.min(most, Math.max(least, value));

/** Cambia un ajuste y la vuelve a armar con él. */
export function tuneCatapult(
  runtime: GameRuntime,
  kind: 'weight' | 'sling' | 'release' | 'cargo',
  way: 1 | -1,
): void {
  if (runtime.catapult.isBusy) return say('Espera a que caiga.');
  const { weight, sling, release, cargo } = useCatapult.getState();
  if (kind === 'weight') useCatapult.setState({ weight: clampTo(weight + way * 500, 500, 6000) });
  else if (kind === 'sling') useCatapult.setState({ sling: clampTo(sling + way * 0.5, 2, 6.5) });
  else if (kind === 'release')
    useCatapult.setState({ release: clampTo(release + way * 5, 10, 80) });
  else useCatapult.setState({ cargo: (cargo + 1) % CARGOES.length });
  armCatapult(runtime);
  const now = useCatapult.getState();
  if (kind === 'weight') say(`Contrapeso de ${now.weight.toLocaleString('es')} kg.`);
  else if (kind === 'sling') say(`Honda de ${now.sling.toLocaleString('es')} m.`);
  else if (kind === 'release') say(`La honda se suelta a ${now.release}° del horizonte.`);
  else say(`Se lanza: ${CARGOES[now.cargo]!.name.toLowerCase()}.`);
}

export const tellFailure = () =>
  say('El contrapeso no puede con la carga: ponle más kilos, o algo más ligero.');

/** Apunta un tiro, y se queda con el de antes. */
export function keepShot(shot: Shot): void {
  const { last, weight, sling, release, cargo } = useCatapult.getState();
  if (last && last.at === shot.at) return;
  const { world } = useWorldStore.getState();
  const piece = loaded(world.entities)[0];
  const kilograms = piece ? getEntityMass(piece) : 0;
  const note = { ...shot, name: CARGOES[cargo]!.name, kilograms, weight, sling, release };
  useCatapult.setState({ last: note, previous: last });
  say(`${note.name}: ha caído a ${Math.round(shot.distance)} m.`);
}
