import { Euler, Quaternion, Vector3, type Camera } from 'three';
import { clamp, dampFactor, type Vec3 } from '@/core/math';
import type { Sight } from '@/editor/mounting';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from '@/state/sessionStore';
import { useSettingsStore } from '@/state/settingsStore';

/** m a los que va la cámara: a pie, en un coche y en algo que vuela. */
const AWAY = { foot: 2.7, car: 6, plane: 9 } as const;
/** m por encima de los que se mira al coche, y a un lado de la cabeza a pie. */
const ABOVE = 1;
const SHOULDER = 0.42;
/** m que se deja con las paredes, y desde los que se ve el propio cuerpo. */
const MARGIN = 0.2;
const CLEAR = 0.7;
/** rad que mira hacia abajo desde detrás de un avión. */
const DOWN = 0.12;
/** 1/s con lo que la cámara acompaña los giros de lo que se conduce. */
const FOLLOWS = 5;
const [NEAREST, FARTHEST] = [0.5, 2.5];

/** Lo que la cámara sabe de un frame a otro. */
const rig = {
  /** Veces la distancia normal: la cambia la rueda. */
  zoom: 1,
  /** m de la cámara a la cabeza de quien se mira; 0 en primera persona. */
  back: 0,
  isFollowing: false,
  trail: new Quaternion(),
};

const facing = new Quaternion();
const heading = new Euler();
const look = new Vector3();
const side = new Vector3();

/** Con algo en la mano se vuelve a primera persona: el cuerpo taparía lo que se hace. */
export function isThirdPerson(): boolean {
  const { mode, jar, meter, torch, extinguisher, gun, held, gripped, drone } =
    useSessionStore.getState();
  const isBusy = jar !== null || [meter, torch, extinguisher, gun, held, gripped].some(Boolean);
  return useSettingsStore.getState().thirdPerson && mode === 'explore' && !drone && !isBusy;
}

/** Si la cámara está tan lejos que el propio cuerpo no la tapa. */
export const seesBody = () => rig.back > CLEAR;

export const changeDistance = (steps: number) => {
  rig.zoom = clamp(rig.zoom * 1.15 ** steps, NEAREST, FARTHEST);
};

export function leaveThirdPerson(): void {
  rig.back = 0;
  rig.isFollowing = false;
}

/** Desde dónde se alcanzan las cosas y hacia dónde: en tercera persona, desde la cabeza y no desde la cámara. */
export function sightOf(camera: Camera): Sight {
  const direction = camera.getWorldDirection(new Vector3());
  const origin = camera.position.clone().addScaledVector(direction, rig.back);
  return { origin: origin.toArray(), direction: direction.toArray() };
}

/** Aleja la cámara de un punto, hacia atrás, hasta donde quepa. */
function pullBack(
  runtime: GameRuntime,
  camera: Camera,
  from: Vec3,
  far: number,
  ignored?: ReadonlySet<string>,
): void {
  camera.getWorldDirection(look);
  const wall = runtime.pick(from, look.clone().negate().toArray(), ignored as never);
  const room = wall ? Math.hypot(...wall.point.map((n, i) => n - from[i]!)) - MARGIN : Infinity;
  rig.back = Math.max(0, Math.min(far * rig.zoom, room));
  camera.position.set(...from).addScaledVector(look, -rig.back);
}

/** Detrás de quien va a pie, mirando por encima de su hombro. */
export function followWalker(
  runtime: GameRuntime,
  camera: Camera,
  { yaw, pitch }: { yaw: number; pitch: number },
): void {
  rig.isFollowing = false;
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  const { eye } = runtime;
  side.set(1, 0, 0).applyQuaternion(camera.quaternion);
  const wall = runtime.pick(eye, side.toArray());
  const room = wall ? Math.hypot(...wall.point.map((n, i) => n - eye[i]!)) - MARGIN : Infinity;
  const from = side.multiplyScalar(clamp(room, 0, SHOULDER)).add(look.set(...eye));
  pullBack(runtime, camera, from.toArray(), AWAY.foot);
}

/**
 * Detrás de lo que se conduce. Un coche se sigue sin inclinarse con él; un avión con palanca, sí,
 * pero con retraso; y si va hacia donde se mira, la vista es la del mundo.
 */
export function followRide(
  runtime: GameRuntime,
  camera: Camera,
  { yaw, pitch }: { yaw: number; pitch: number },
  dt: number,
  style: 'car' | 'stick' | 'aim',
): void {
  const id = runtime.driving!;
  const pose = runtime.poseOf(id);
  if (!pose) return;
  facing.set(...pose.rotation);
  if (style === 'car')
    facing.setFromEuler(heading.set(0, heading.setFromQuaternion(facing, 'YXZ').y, 0, 'YXZ'));
  if (rig.isFollowing) rig.trail.slerp(facing, dampFactor(FOLLOWS, dt));
  else rig.trail.copy(facing);
  rig.isFollowing = true;
  camera.rotation.set(style === 'stick' ? pitch - DOWN : pitch, yaw, 0, 'YXZ');
  if (style !== 'aim') camera.quaternion.premultiply(rig.trail);
  const [x, y, z] = pose.position;
  const ignored = new Set<string>(runtime.piecesWith(id).map((piece) => piece.id));
  const far = runtime.flown ? AWAY.plane : AWAY.car;
  pullBack(runtime, camera, [x, y + ABOVE, z], far, ignored);
}
