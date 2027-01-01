import { create } from 'zustand';
import { createId } from '@/core/id';
import { compose, inverse, quatFromEuler, type Transform, type Vec3 } from '@/core/math';
import * as history from '@/editor/history';
import { createEntity } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import type { MaterialId } from '@/materials/catalog';
import { isInTunnel, TUNNEL, TUNNEL_SPOT } from '@/game/level/windTunnel';
import type { TunnelReading } from '@/game/runtime/AirLoads';
import { action, range, toggle, unit, type RigSetting } from '@/game/runtime/rigs/Rig';
import { useSessionStore } from './sessionStore';
import { useWorldStore } from './worldStore';

export const [TUNNEL_SLOWEST, TUNNEL_STEP] = [20, 20];
/**
 * km/h a los que puede llegar, como mucho, la velocidad máxima que se elija. Más no da un túnel de
 * sección constante: al rozar Mach 1, el aire se atasca alrededor de lo que se prueba.
 */
export const TUNNEL_LIMIT = 1200;

/** Lo que se ha medido de algo, para compararlo con lo siguiente. */
export interface TunnelNote extends TunnelReading {
  readonly name: string;
  /** km/h */
  readonly speed: number;
}

interface TunnelState {
  readonly isOn: boolean;
  /** km/h */
  readonly speed: number;
  /** km/h que da el ventilador como mucho. */
  readonly most: number;
  readonly hasSmoke: boolean;
  /** Grados que se ha levantado el morro desde que se puso. */
  readonly angle: number;
  readonly now: TunnelNote | null;
  readonly previous: TunnelNote | null;
  readonly isNear: boolean;
}

export const useTunnel = create<TunnelState>()(() => ({
  isOn: false,
  speed: 100,
  most: 600,
  hasSmoke: true,
  angle: 0,
  now: null,
  previous: null,
  isNear: false,
}));

const say = (notice: string) => useSessionStore.setState({ notice });

/** Lo que pone el botón empieza así: es lo que quita al cambiar. */
const MARK = 'tunel-';
const { x: X, floor: FLOOR } = TUNNEL;
const { z: Z, y: Y } = TUNNEL_SPOT;

interface Model {
  readonly name: string;
  readonly build: (() => EntityRecord) | null;
}
const put = (
  type: string,
  name: string,
  params: Record<string, number>,
  position: Vec3,
  { rotation = [0, 0, 0, 1], materialId }: Partial<Transform> & { materialId?: MaterialId } = {},
): Model => ({
  name,
  build: () =>
    createEntity(type, {
      name,
      params,
      anchored: true,
      ...(materialId && { materialId }),
      transform: { position, rotation },
    }),
});
/** Con la punta al viento, y con la punta hacia atrás. */
const [AHEAD, ASTERN] = [quatFromEuler(-Math.PI / 2, 0, 0), quatFromEuler(Math.PI / 2, 0, 0)];

/** Todos con la misma cara al viento, 1 m de alto, menos los tres últimos. */
const MODELS: readonly Model[] = [
  put('primitive.sphere', 'Bola', { radius: 0.5 }, [X, Y, Z], { materialId: 'plastic' }),
  put('primitive.box', 'Cubo', {}, [X, Y, Z], { materialId: 'wood' }),
  put('primitive.cone', 'Cono, de punta', { height: 1.5 }, [X, Y, Z], { rotation: AHEAD }),
  put('primitive.cone', 'Cono, de culo', { height: 1.5 }, [X, Y, Z], { rotation: ASTERN }),
  put('primitive.plate', 'Plancha de canto', { width: 1, depth: 1.5 }, [X, Y, Z]),
  put('mechanics.wing', 'Ala', { span: 3, chord: 1.2, height: 1.2 }, [X, FLOOR + 0.6, Z]),
  put('vehicle.kart', 'Coche', {}, [X, FLOOR + 0.451, Z + 0.5]),
  put('ballistics.dummy', 'Maniquí de pie', {}, [X, FLOOR + 0.876, Z], {
    rotation: [0, 1, 0, 0],
  }),
  { name: 'Nada', build: null },
];

/** Lo que hay ahora en el túnel, donde se ve. */
export function tunnelPieces(poseOf: (id: EntityId) => Transform | null): EntityRecord[] {
  return Object.values(useWorldStore.getState().world.entities).filter(({ id, transform }) =>
    isInTunnel((poseOf(id) ?? transform).position),
  );
}

export function toggleTunnel(): void {
  const { isOn, speed } = useTunnel.getState();
  useTunnel.setState({ isOn: !isOn });
  say(isOn ? 'Ventilador apagado.' : `Viento a ${speed} km/h.`);
}

export function changeTunnelSpeed(way: 1 | -1): void {
  const { speed: before, most } = useTunnel.getState();
  const next = before + way * TUNNEL_STEP;
  const speed = Math.min(most, Math.max(TUNNEL_SLOWEST, next));
  useTunnel.setState({ speed });
  say(
    next > most
      ? `Viento a ${speed} km/h, su máximo: se cambia en AJUSTES.`
      : `Viento a ${speed} km/h.`,
  );
}

/** Pone la velocidad máxima; el viento no se queda por encima de ella. */
const setMost = (most: number) =>
  useTunnel.setState(({ speed }) => ({ most, speed: Math.min(speed, most) }));

export function tunnelSettings(): readonly RigSetting[] {
  const { isOn, speed, most, hasSmoke } = useTunnel.getState();
  return [
    action(isOn ? 'Parar el viento' : 'Dar viento', 'power'),
    action('Otro modelo', 'model'),
    action('Bajar el morro 5°', 'down'),
    action('Levantar el morro 5°', 'up'),
    range('Viento', speed, [TUNNEL_SLOWEST, most, 5], unit('km/h'), (value) =>
      useTunnel.setState({ speed: value }),
    ),
    range(
      'Velocidad máxima',
      most,
      [100, TUNNEL_LIMIT, 50],
      unit('km/h'),
      setMost,
      'Más de 1200 no: cerca de la velocidad del sonido, el aire se atasca en el túnel.',
    ),
    toggle('Humo', hasSmoke, (on) => useTunnel.setState({ hasSmoke: on })),
  ];
}

export const toggleSmoke = () => useTunnel.setState(({ hasSmoke }) => ({ hasSmoke: !hasSmoke }));

/** Quita lo que puso el botón y pone lo siguiente. Lo del jugador no se toca. */
export function nextModel(poseOf: (id: EntityId) => Transform | null): void {
  const { world } = useWorldStore.getState();
  const mine = Object.values(world.entities).filter(({ id }) => id.startsWith(MARK));
  if (tunnelPieces(poseOf).some(({ id }) => !id.startsWith(MARK)))
    return say('Hay algo tuyo en el túnel: quítalo antes de poner un modelo.');
  const now = MODELS.findIndex(({ name }) => name === mine[0]?.name);
  const model = MODELS[(now + 1) % MODELS.length]!;
  const made = model.build?.();
  useWorldStore.setState((state) => {
    const bare = history.withoutEntities(
      state.world,
      mine.map(({ id }) => id),
    );
    const piece = made && { ...made, id: MARK + createId() };
    return history.commit(state, piece ? history.withEntities(bare, [piece]) : bare);
  });
  useTunnel.setState({ angle: 0 });
  say(model.build ? `En el túnel: ${model.name.toLowerCase()}.` : 'El túnel queda vacío.');
}

const TILT = 5;
/** Levanta o baja el morro de todo lo que hay en el túnel, a la vez. */
export function tiltModel(poseOf: (id: EntityId) => Transform | null, way: 1 | -1): void {
  const pieces = tunnelPieces(poseOf);
  if (pieces.length === 0) return say('No hay nada en el túnel: pon un modelo, o algo tuyo.');
  if (pieces.some(({ anchored }) => !anchored))
    return say('Eso está suelto: ánclalo en el inspector para poder inclinarlo.');
  const center: Transform = { position: [X, Y, Z], rotation: [0, 0, 0, 1] };
  const turned = { ...center, rotation: quatFromEuler((way * TILT * Math.PI) / 180, 0, 0) };
  const turn = compose(turned, inverse(center));
  useWorldStore.setState((state) =>
    history.commit(
      state,
      history.withEntities(
        state.world,
        pieces.map((piece) => ({ ...piece, transform: compose(turn, piece.transform) })),
      ),
    ),
  );
  const angle = useTunnel.getState().angle + way * TILT;
  useTunnel.setState({ angle });
  say(`Morro a ${angle}°.`);
}

/** Se queda con lo que se mide, y con lo de antes si era otra cosa. */
export function keepReading(now: TunnelNote | null): void {
  const { now: last, previous } = useTunnel.getState();
  const isOther = last !== null && last.name !== now?.name;
  useTunnel.setState({ now, previous: isOther ? last : previous });
}
