import { create } from 'zustand';
import { boundsOf } from '@/core/geometry';
import { createId } from '@/core/id';
import * as history from '@/editor/history';
import { createEntity, getPart } from '@/entities/registry';
import { rulesOf } from '@/entities/simulation';
import type { EntityId, EntityRecord } from '@/entities/types';
import { TOWER } from '@/game/level/dropTower';
import type { Fall } from '@/game/runtime/DropTower';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { MaterialId } from '@/materials/catalog';
import { useSessionStore } from './sessionStore';
import { useWorldStore } from './worldStore';

export interface FallNote extends Fall {
  readonly name: string;
}

interface TowerState {
  /** Índice en TOWER_CARGOES. */
  readonly cargo: number;
  readonly falls: readonly FallNote[];
  readonly previous: readonly FallNote[];
  /** Parte del aire que queda en el tubo, y s del reloj, tal como se leen. */
  readonly air: number;
  readonly time: number;
  readonly isNear: boolean;
  /** Se ha pedido soltar, y falta subir la carga. */
  readonly isDue: boolean;
}

export const useTower = create<TowerState>()(() => ({
  cargo: 0,
  falls: [],
  previous: [],
  air: 1,
  time: 0,
  isNear: false,
  isDue: false,
}));

const say = (notice: string) => useSessionStore.setState({ notice });

/** Lo que pone la torre empieza así: es lo que recoge al cargarla otra vez. */
const MARK = 'torre-';

interface Piece {
  readonly name: string;
  readonly type: string;
  readonly params: Readonly<Record<string, number>>;
  readonly materialId?: MaterialId;
  /** m desde el eje del tubo. */
  readonly aside: number;
}
/** Una plancha de gramos, con la forma de la pluma que dibuja la vista. */
const feather = (aside: number): Piece => ({
  name: 'Pluma',
  type: 'primitive.box',
  params: { width: 0.07, height: 0.005, depth: 0.36 },
  materialId: 'foam',
  aside,
});
const ball = (aside: number): Piece => ({
  name: 'Bola de acero',
  type: 'primitive.sphere',
  params: { radius: 0.11 },
  materialId: 'steel',
  aside,
});
export const TOWER_CARGOES: readonly {
  readonly name: string;
  readonly pieces: readonly Piece[];
}[] = [
  { name: 'Pluma y bola de acero', pieces: [feather(-0.3), ball(0.3)] },
  { name: 'Pluma', pieces: [feather(0)] },
  {
    name: 'Maniquí',
    pieces: [{ name: 'Maniquí', type: 'ballistics.dummy', params: { helmet: 1 }, aside: 0 }],
  },
  {
    name: 'Bola de acero y balón de corcho blanco',
    pieces: [
      ball(-0.4),
      {
        name: 'Balón de corcho blanco',
        type: 'primitive.sphere',
        params: { radius: 0.3 },
        materialId: 'foam',
        aside: 0.35,
      },
    ],
  },
];

const ours = (entities: Readonly<Record<EntityId, EntityRecord>>) =>
  Object.values(entities).filter(({ id }) => id.startsWith(MARK));
/** Es la pluma de la torre: la vista la dibuja como tal. */
export const towerFeathers = (entities: Readonly<Record<EntityId, EntityRecord>>) =>
  ours(entities).filter(({ name }) => name === 'Pluma');

/** Pone la carga en lo alto del tubo, colgada de su gancho. */
export function loadTower(runtime: GameRuntime): void {
  const { pieces } = TOWER_CARGOES[useTower.getState().cargo]!;
  const placed = pieces.map(({ name, type, params, materialId, aside }): EntityRecord => {
    const made = createEntity(type, {
      name,
      params,
      ...(materialId && { materialId }),
      anchored: true,
    });
    const { min } = boundsOf(getPart(type).shapes(made.params));
    // Por abajo, todo sale de la misma altura.
    const y = TOWER.gate + TOWER.drop - min[1];
    return {
      ...made,
      id: (MARK + createId()) as EntityId,
      transform: { ...made.transform, position: [TOWER.x, y, TOWER.z + aside] },
    };
  });
  runtime.tower.forget();
  useWorldStore.setState((state) => {
    const old = ours(state.world.entities).map(({ id }) => id);
    const bare = history.withoutEntities(state.world, old);
    return history.commit(state, history.withEntities(bare, placed));
  });
}

/** Al acercarse, ya hay algo colgado. */
export function readyTower(runtime: GameRuntime): void {
  if (runtime.replay.isOn || ours(useWorldStore.getState().world.entities).length > 0) return;
  loadTower(runtime);
}

/** Suelta la carga; si ya ha caído, la sube antes. */
export function dropTower(runtime: GameRuntime): void {
  const { tower } = runtime;
  if (tower.isBusy) return say('Espera a que caiga.');
  const { world } = useWorldStore.getState();
  if (rulesOf(world.simulation).gravity[1] > -0.1) return say('Sin gravedad no cae nada.');
  const hung = ours(world.entities);
  if (hung.length === 0 || hung.some(({ anchored }) => !anchored)) {
    loadTower(runtime);
    useTower.setState({ isDue: true });
    return;
  }
  const ids = hung.map(({ id }) => id);
  useWorldStore.setState((state) => {
    const free = hung.map((piece) => ({ ...piece, anchored: false }));
    const next = history.withEntities(state.world, free);
    return history.commit(state, { ...next, running: [...next.running, ...ids] });
  });
  const { falls } = useTower.getState();
  useTower.setState((state) => ({
    isDue: false,
    falls: [],
    previous: falls.length > 0 ? falls : state.previous,
  }));
  tower.watch(hung.map(({ id, transform }) => ({ id, y: transform.position[1] })));
}

export function nextCargo(runtime: GameRuntime): void {
  if (runtime.tower.isBusy) return say('Espera a que caiga.');
  const cargo = (useTower.getState().cargo + 1) % TOWER_CARGOES.length;
  useTower.setState({ cargo, isDue: false });
  loadTower(runtime);
  say(`Arriba hay: ${TOWER_CARGOES[cargo]!.name.toLowerCase()}.`);
}

export function togglePump({ tower }: GameRuntime): void {
  tower.isPumping = !tower.isPumping;
  say(tower.isPumping ? 'La bomba saca el aire del tubo.' : 'El aire vuelve a entrar en el tubo.');
}

/** Sube o baja a quien juega; si la cabina no está, la llama. */
export function callLift({ tower }: GameRuntime, to: 'up' | 'down'): void {
  if (tower.isAboard) return;
  if (tower.isLiftMoving) return say('El ascensor ya viene.');
  const here = to === 'up' ? 'down' : 'up';
  if (tower.isLiftAt(here)) return tower.sendLift(to, true);
  tower.sendLift(here, false);
  say('Viene el ascensor.');
}

/** Apunta lo que ya ha caído. */
export function keepFalls({ falls }: { readonly falls: readonly Fall[] }): void {
  if (falls.length === useTower.getState().falls.length) return;
  const { entities } = useWorldStore.getState().world;
  useTower.setState({
    falls: falls.map((fall) => ({ ...fall, name: entities[fall.id]?.name ?? 'Pieza' })),
  });
}
