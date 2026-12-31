import { create } from 'zustand';
import { createId } from '@/core/id';
import { distance, quatFromEuler, type Transform } from '@/core/math';
import { withFragment } from '@/editor/fragment';
import * as history from '@/editor/history';
import { carryTo } from '@/editor/onRail';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import { CAR_HEIGHT, createCrashCar } from '@/experiments/crash';
import { CRASH, CRASH_BAY } from '@/game/level/crashTrack';
import { worstOf } from '@/game/runtime/Dents';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { CrashRecord } from '@/systems/ballistics/injury';
import { mechanismOf } from '@/systems/mechanics/mechanisms';
import { toggleRunning } from './editorActions';
import { useSessionStore } from './sessionStore';
import { useWorldStore } from './worldStore';

const [SLOWEST, FASTEST, STEP] = [20, 150, 10];
/** Lo que ha puesto la pista: lo del jugador no se toca. */
const MARK = 'choque-';

/** Un choque, y lo que llevaba el maniquí. */
export interface Crash extends CrashRecord {
  readonly worn: string;
  /** m que se ha hundido el morro; null si es rígido. */
  readonly dent: number | null;
}

interface CrashState {
  /** km/h */
  readonly speed: number;
  /** El último choque y el anterior, para compararlos. */
  readonly last: Crash | null;
  readonly previous: Crash | null;
  /** El coche que usa la pista, y dónde estaba en la salida. */
  readonly car: { readonly id: EntityId; readonly start: Transform } | null;
  /** Se está junto a la pista. */
  readonly isNear: boolean;
  /** Volvía a la salida: hay que lanzarlo en cuanto llegue. */
  readonly isDue: boolean;
}
export const useCrash = create<CrashState>(() => ({
  speed: 50,
  last: null,
  previous: null,
  car: null,
  isNear: false,
  isDue: false,
}));

const say = (notice: string) => useSessionStore.setState({ notice });

export function changeCrashSpeed(way: 1 | -1): void {
  const speed = Math.min(FASTEST, Math.max(SLOWEST, useCrash.getState().speed + way * STEP));
  useCrash.setState({ speed });
  say(`Chocará a ${speed} km/h.`);
}

/** El coche de la pista: el último que ha chocado, o el que haya en la salida, aunque sea del jugador. */
export function crashCar(): EntityRecord | null {
  const { entities } = useWorldStore.getState().world;
  const known = entities[useCrash.getState().car?.id ?? ''];
  if (known) return known;
  return (
    Object.values(entities).find(({ type, transform: { position } }) => {
      if (!getPart(type).vehicle) return false;
      const [x, , z] = position;
      return Math.abs(x - CRASH.x) < CRASH_BAY.aside && Math.abs(z - CRASH.start) < CRASH_BAY.along;
    }) ?? null
  );
}

const isLive = (car: EntityRecord) =>
  mechanismOf(car.id, useWorldStore.getState().world)?.live ?? false;

/** Apagado se quedaría aparcado junto al muro: se lleva a la salida, como se construyó. */
function takeBack(car: EntityRecord): void {
  const { start } = useCrash.getState().car!;
  useWorldStore.setState((state) => {
    const { world } = state;
    const pieces = mechanismOf(car.id, world)?.entities ?? [car];
    const ids = new Set(pieces.map(({ id }) => id));
    const moved = carryTo(pieces, world.entities[car.id]!.transform, start);
    const running = world.running.filter((id) => !ids.has(id));
    return history.commit(state, { ...history.withEntities(world, moved), running });
  });
}

/** El maniquí del coche de la pista. */
function crashDummy(): EntityRecord | null {
  const car = crashCar();
  const pieces = car ? (mechanismOf(car.id, useWorldStore.getState().world)?.entities ?? []) : [];
  return pieces.find(({ type }) => type === 'ballistics.dummy') ?? null;
}

export type Protection = 'belt' | 'airbag' | 'helmet';

/** Lo que lleva, para leerlo. */
export function describeProtection({ params }: Pick<EntityRecord, 'params'>): string {
  const { params: specs } = getPart('ballistics.dummy');
  const belts = specs.find(({ key }) => key === 'belt')!.options!;
  const worn = [
    params.belt === 2 ? 'sin cinturón' : `cinturón ${belts[params.belt!]!.toLowerCase()}`,
    ...(params.airbag ? ['airbag'] : []),
    ...(params.helmet ? ['casco'] : []),
  ].join(' + ');
  return worn[0]!.toUpperCase() + worn.slice(1);
}

/** Pasa a la opción siguiente, con el coche en la salida. */
export function changeProtection(runtime: GameRuntime, kind: Protection): void {
  if (!crashDummy()) bringCar(runtime);
  const dummy = crashDummy();
  if (!dummy) return say('Al coche le falta un maniquí sentado.');
  if (useCrash.getState().car) takeBack(crashCar()!);
  const count = getPart(dummy.type).params.find(({ key }) => key === kind)!.options!.length;
  let worn = dummy;
  useWorldStore.setState((state) => {
    const now = state.world.entities[dummy.id]!;
    const value = ((now.params[kind] ?? 0) + 1) % count;
    worn = { ...now, params: { ...now.params, [kind]: value } };
    return history.commit(state, history.withEntities(state.world, [worn]));
  });
  say(`${describeProtection(worn)}.`);
}

/** Cambia el morro del coche: uno que se aplasta, o uno rígido. */
export function changeNose(runtime: GameRuntime): void {
  if (!crashCar()) bringCar(runtime);
  const car = crashCar();
  if (!car) return;
  const noses = getPart(car.type).params.find(({ key }) => key === 'crumple')?.options;
  if (!noses) return say('Ese vehículo no tiene morro que se aplaste.');
  if (useCrash.getState().car) takeBack(car);
  let now = car;
  useWorldStore.setState((state) => {
    const known = state.world.entities[car.id]!;
    now = {
      ...known,
      params: { ...known.params, crumple: (known.params.crumple! + 1) % noses.length },
    };
    return history.commit(state, history.withEntities(state.world, [now]));
  });
  say(`Morro: ${noses[now.params.crumple!]!.toLowerCase()}.`);
}

/** Devuelve el coche a la salida, entero. Si no hay ninguno, pone uno con su maniquí. */
export function bringCar(runtime: GameRuntime): void {
  const car = crashCar();
  if (car) {
    if (runtime.driving === car.id) runtime.leaveVehicle();
    if (useCrash.getState().car) takeBack(car);
    return say('Coche en la salida, como nuevo.');
  }
  const made = createCrashCar({
    position: [CRASH.x, CAR_HEIGHT, CRASH.start],
    rotation: quatFromEuler(0, Math.PI, 0),
  });
  const names = new Map(made.entities.map(({ id }) => [id, MARK + createId()]));
  const entities = made.entities.map((one) => ({ ...one, id: names.get(one.id)! }));
  const connections = made.connections.map((link) => ({
    ...link,
    a: names.get(link.a)!,
    b: names.get(link.b!)!,
  }));
  if (runtime.overlapOf(entities, connections))
    return say('Hay algo en la salida de la pista: apártalo antes.');
  useWorldStore.setState((state) =>
    history.commit(
      state,
      withFragment(state.world, { entities, connections, controls: {}, programs: {} }),
    ),
  );
  say('Coche listo, con un maniquí. Elige la velocidad y pulsa CHOCAR.');
}

/** El cable tira del coche contra el muro. */
export function launchCrash(runtime: GameRuntime): void {
  const car = crashCar();
  if (!car) {
    bringCar(runtime);
    if (crashCar()) useCrash.setState({ isDue: true });
    return;
  }
  if (runtime.isTowing) return say('Ya va hacia el muro.');
  const { car: known } = useCrash.getState();
  const isAway = known !== null && distance(car.transform.position, known.start.position) > 0.01;
  if (known && (isLive(car) || isAway)) {
    // Primero vuelve a la salida; la pista lo lanza en cuanto esté allí.
    takeBack(car);
    useCrash.setState({ isDue: true });
    return;
  }
  if (!isLive(car)) toggleRunning(car.id);
  if (!isLive(car)) return say('Ese coche no se puede poner en marcha.');
  useCrash.setState({ isDue: false, car: { id: car.id, start: car.transform } });
  const { speed } = useCrash.getState();
  runtime.startTow(car.id, speed / 3.6, CRASH.wall);
  say(`A ${speed} km/h contra el muro.`);
}

/** Se queda con el choque, y con el de antes para compararlos. */
export function keepCrash(runtime: GameRuntime, record: CrashRecord, dummy: EntityRecord): void {
  const { last } = useCrash.getState();
  if (last?.id === record.id && last.samples === record.samples) return;
  const car = crashCar();
  const isRigid = !car || !getPart(car.type).vehicle!(car.params).crumple;
  const dent = isRigid ? null : worstOf(runtime.dentOf(car.id));
  useCrash.setState({
    last: { ...record, worn: describeProtection(dummy), dent },
    previous: last,
  });
}
