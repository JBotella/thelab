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
import { action, choice, digits, range, unit, type RigSetting } from '@/game/runtime/rigs/Rig';
import { getMaterial, type MaterialId } from '@/materials/catalog';
import { keyNameOf } from './keys';
import { useSessionStore } from './sessionStore';
import { useSettingsStore } from './settingsStore';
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
  /** La bola a medida. */
  readonly custom: { readonly materialId: MaterialId; readonly kilograms: number };
  /** En la honda va quien juega. */
  readonly isRider: boolean;
}

/** Lo que pesa lo que pone el contrapeso, en kg, y los m de honda y grados que admite. */
const REACHES = { weight: [500, 10_000], sling: [2, 6.5], release: [10, 80] } as const;

export const useCatapult = create<CatapultState>()(() => ({
  weight: 4000,
  sling: 5,
  release: 45,
  cargo: 0,
  last: null,
  previous: null,
  isNear: false,
  isDue: false,
  custom: { materialId: 'wood', kilograms: 50 },
  isRider: false,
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
  ball('Bola a tu medida', 0.25, 'wood'),
];
const CUSTOM = CARGOES.length - 1;
/** Quien juega va de pie en la bolsa. */
const YOU = { name: 'Tú', rest: 0.35 } as const;

/** De qué puede ser la bola a medida. */
const STUFFS: readonly { readonly name: string; readonly id: MaterialId }[] = [
  { name: 'Madera', id: 'wood' },
  { name: 'Corcho blanco', id: 'foam' },
  { name: 'Hielo', id: 'ice' },
  { name: 'Goma', id: 'rubber' },
  { name: 'Piedra', id: 'concrete' },
  { name: 'Acero', id: 'steel' },
  { name: 'Plomo', id: 'lead' },
];
/** m de radio de la mayor bola que cabe en la honda, y kg de la que más pesa. */
const [WIDEST, HEAVIEST] = [0.55, 1000];
const densityOf = (id: MaterialId) => getMaterial(id).physical.density;
/** kg de la mayor que cabe de ese material. */
const mostOf = (id: MaterialId) =>
  Math.min(HEAVIEST, Math.floor(densityOf(id) * (4 / 3) * Math.PI * WIDEST ** 3));

/** Lo que se lanza ahora: cómo se llama y cuánto levanta del suelo su centro. */
export const cargoNow = ({ cargo, custom, isRider }: CatapultState): Cargo | typeof YOU => {
  if (isRider) return YOU;
  return pieceOf(cargo, custom);
};
function pieceOf(cargo: number, { materialId, kilograms }: CatapultState['custom']): Cargo {
  const known = CARGOES[cargo]!;
  if (cargo !== CUSTOM) return known;
  const radius = Math.cbrt((3 * kilograms) / (4 * Math.PI * densityOf(materialId)));
  return ball(known.name, radius, materialId);
}

const loaded = (entities: Readonly<Record<EntityId, EntityRecord>>) =>
  Object.values(entities).filter(({ id }) => id.startsWith(MARK));

/** Baja el brazo y pone la carga en la honda. */
export function armCatapult(runtime: GameRuntime): void {
  const { weight, sling, release, cargo, custom } = useCatapult.getState();
  const { name, type, params, materialId, rotation = [0, 0, 0, 1], rest } = pieceOf(cargo, custom);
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
  useCatapult.setState({ isRider: false });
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

/** Se sube a la honda quien juega: pesa lo que haya puesto en la báscula. */
export function rideCatapult(runtime: GameRuntime): void {
  const { catapult } = runtime;
  if (catapult.isBusy) return say('Espera a que caiga.');
  const { weight, sling, release } = useCatapult.getState();
  const gravity = -rulesOf(useWorldStore.getState().world.simulation).gravity[1];
  if (gravity < 0.5) return say('Sin gravedad, el contrapeso no cae.');
  useWorldStore.setState((state) => {
    const old = loaded(state.world.entities).map((one) => one.id);
    return old.length === 0
      ? state
      : history.commit(state, history.withoutEntities(state.world, old));
  });
  const load = useSettingsStore.getState().bodyMass;
  catapult.board({ ...CATAPULT_FRAME, weight, sling, release, gravity, load });
  useCatapult.setState({ isRider: true, isDue: true });
  say(`¡Agárrate! En el aire, ${keyNameOf('jump')} abre el paracaídas.`);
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
  if (catapult.rider) {
    useCatapult.setState({ isDue: false });
    return catapult.fire();
  }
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
  if (kind === 'weight')
    useCatapult.setState({ weight: clampTo(weight + way * 500, ...REACHES.weight) });
  else if (kind === 'sling')
    useCatapult.setState({ sling: clampTo(sling + way * 0.5, ...REACHES.sling) });
  else if (kind === 'release')
    useCatapult.setState({ release: clampTo(release + way * 5, ...REACHES.release) });
  else useCatapult.setState({ cargo: (cargo + 1) % CARGOES.length });
  armCatapult(runtime);
  const now = useCatapult.getState();
  if (kind === 'weight') say(`Contrapeso de ${now.weight.toLocaleString('es')} kg.`);
  else if (kind === 'sling') say(`Honda de ${now.sling.toLocaleString('es')} m.`);
  else if (kind === 'release') say(`La honda se suelta a ${now.release}° del horizonte.`);
  else say(`Se lanza: ${CARGOES[now.cargo]!.name.toLowerCase()}.`);
}

/** Lo que se ajusta con precisión. Cada cambio la vuelve a armar. */
export function catapultSettings(runtime: GameRuntime): readonly RigSetting[] {
  const { weight, sling, release, cargo, custom } = useCatapult.getState();
  const set = (change: Partial<CatapultState>) => {
    if (runtime.catapult.isBusy) return say('Espera a que caiga.');
    useCatapult.setState(change);
    armCatapult(runtime);
  };
  const knob = (
    label: string,
    key: keyof typeof REACHES,
    value: number,
    step: number,
    format: (value: number) => string,
    hint: string,
  ) => range(label, value, [...REACHES[key], step], format, (next) => set({ [key]: next }), hint);
  const { materialId, kilograms } = custom;
  const { params } = pieceOf(cargo, custom);
  return [
    action('Lanzar', 'fire'),
    action('Armar', 'arm'),
    action('Subirte tú', 'ride'),
    choice('Qué se lanza', CARGOES, CARGOES[cargo]!.name, (one) =>
      set({ cargo: CARGOES.indexOf(one) }),
    ),
    ...(cargo === CUSTOM
      ? [
          choice('De', STUFFS, STUFFS.find(({ id }) => id === materialId)!.name, ({ id }) =>
            set({ custom: { materialId: id, kilograms: Math.min(kilograms, mostOf(id)) } }),
          ),
          range(
            'Peso',
            kilograms,
            [1, mostOf(materialId), 1],
            unit('kg'),
            (next) => set({ custom: { materialId, kilograms: next } }),
            `Mide ${digits(params.radius! * 200)} cm de ancho.`,
          ),
        ]
      : []),
    knob('Contrapeso', 'weight', weight, 50, unit('kg'), 'Cuanto más pesa, más energía da.'),
    knob(
      'Honda',
      'sling',
      sling,
      0.1,
      unit('m', 1),
      'Más larga, sale más deprisa, hasta cierto punto.',
    ),
    knob(
      'Gancho',
      'release',
      release,
      1,
      (value) => `${digits(value)}°`,
      'A qué inclinación se suelta: más grados, más alto.',
    ),
  ];
}

export const tellFailure = () =>
  say('El contrapeso no puede con la carga: ponle más kilos, o algo más ligero.');

/** Lo que le haría a una persona caer a esos m/s. */
export function describeLanding(speed: number): string {
  const height = digits(speed ** 2 / (2 * 9.81), 1);
  const like = `Como saltar desde ${height} m:`;
  if (speed < 7) return `${like} caes de pie.`;
  return speed < 12 ? `${like} te romperías algo.` : `${like} de verdad, no lo contarías.`;
}

/** Apunta un tiro, y se queda con el de antes. */
export function keepShot(shot: Shot): void {
  const state = useCatapult.getState();
  const { last, weight, sling, release } = state;
  if (last && last.at === shot.at) return;
  const { world } = useWorldStore.getState();
  const piece = loaded(world.entities)[0];
  const own = shot.rider ? useSettingsStore.getState().bodyMass : 0;
  const kilograms = piece ? getEntityMass(piece) : own;
  const note = {
    ...shot,
    name: shot.rider ? YOU.name : cargoNow(state).name,
    kilograms,
    weight,
    sling,
    release,
  };
  useCatapult.setState({ last: note, previous: last });
  say(
    shot.rider
      ? `Has caído a ${Math.round(shot.distance)} m. ${describeLanding(shot.rider.landing)}`
      : `${note.name}: ha caído a ${Math.round(shot.distance)} m.`,
  );
}
