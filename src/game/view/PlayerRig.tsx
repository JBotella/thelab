import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Euler, PerspectiveCamera, Quaternion, Vector3, type Camera } from 'three';
import { dampFactor, lerp, type Vec3 } from '@/core/math';
import { zoomedFov } from '@/game/input/zoom';
import { FlightControls, type Flown } from '@/game/input/FlightControls';
import { PlayerInput } from '@/game/input/PlayerInput';
import type { Level } from '@/game/level/types';
import type { EntityId } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { chasedBy } from '@/state/sled';
import { useSettingsStore } from '@/state/settingsStore';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { shortest } from '@/systems/flight/aim';
import { buffetAt } from '@/systems/vehicles/sonic';

/** Antes que cualquier otro useFrame, para que todos vean el estado ya actualizado. */
const UPDATE_FIRST = -1;

const facing = new Quaternion();
const heading = new Euler();

/** Lo deprisa que la vista llega al zoom pedido, en 1/s. */
const ZOOM_RESPONSE = 14;

/** Lleva la cámara hacia un campo de visión. */
function setFov(camera: Camera, fov: number, part: number): void {
  if (!(camera instanceof PerspectiveCamera) || camera.fov === fov) return;
  const next = lerp(camera.fov, fov, part);
  camera.fov = Math.abs(next - fov) < 0.01 ? fov : next;
  camera.updateProjectionMatrix();
}

/** m a los que se sigue un dron, por cada m de su ancho, y los que se deja con las paredes. */
const CHASE = 2.6;
const MARGIN = 0.2;
/** Desde dónde mira el propio dron, respecto a su controladora. */
const LENS: Vec3 = [0, 0.03, -0.12];

const sight = new Vector3();
const onboardAt = new Vector3();

/** Pone la cámara detrás del dron que se pilota, o en él. */
function followDrone(
  runtime: GameRuntime,
  camera: Camera,
  { yaw, pitch }: { yaw: number; pitch: number },
): void {
  const id = runtime.piloting!;
  const pose = runtime.poseOf(id);
  if (!pose) return;
  facing.set(...pose.rotation);
  if (useSessionStore.getState().onboard) {
    camera.position.set(...pose.position).add(onboardAt.set(...LENS).applyQuaternion(facing));
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    camera.quaternion.premultiply(facing);
    return;
  }
  // Detrás de él, pero sin inclinarse con él.
  camera.rotation.set(pitch, heading.setFromQuaternion(facing, 'YXZ').y + yaw, 0, 'YXZ');
  const back = camera.getWorldDirection(sight).negate().toArray();
  const pieces = runtime.piecesWith(id);
  const spread = Math.max(
    ...pieces.map(({ id: piece }) => {
      const [x, , z] = runtime.poseOf(piece)?.position ?? pose.position;
      return Math.hypot(x - pose.position[0], z - pose.position[2]);
    }),
  );
  const from: Vec3 = [pose.position[0], pose.position[1] + 0.25 + spread * 0.4, pose.position[2]];
  const wall = runtime.pick(from, back, new Set(pieces.map((piece) => piece.id)));
  const room = wall ? Math.hypot(...wall.point.map((n, i) => n - from[i]!)) - MARGIN : Infinity;
  const far = Math.max(0.3, Math.min(0.9 + spread * CHASE, room));
  camera.position.set(...from).addScaledVector(sight, far);
}

/** m a los que se sigue una vagoneta, y m por encima de ella a los que se mira. */
const SLED_AWAY = 8;
const SLED_ABOVE = 0.9;
const LOWEST = 0.35;

/** Pone la cámara detrás y a un lado de la vagoneta que corre sola; el ratón la rodea. */
function followSled(
  runtime: GameRuntime,
  id: EntityId,
  camera: Camera,
  { yaw, pitch }: { yaw: number; pitch: number },
): void {
  const pose = runtime.poseOf(id);
  if (!pose) return;
  facing.set(...pose.rotation);
  camera.rotation.set(pitch, heading.setFromQuaternion(facing, 'YXZ').y + yaw, 0, 'YXZ');
  const [x, y, z] = pose.position;
  camera.position.set(x, y + SLED_ABOVE, z);
  camera.position.addScaledVector(camera.getWorldDirection(sight), -SLED_AWAY);
  camera.position.y = Math.max(camera.position.y, LOWEST);
}

/** m y rad que tiembla la vista, como mucho. */
const TREMBLE = 0.012;
const TILT = 0.004;

/** El temblor de quien viaja cerca de Mach 1. */
function tremble(camera: Camera, time: number, rough: number): void {
  const wave = (rate: number, shift: number) =>
    0.6 * Math.sin(time * rate + shift) + 0.4 * Math.sin(time * rate * 1.73 + shift * 2);
  camera.position.y += TREMBLE * rough * wave(71, 0);
  camera.position.x += TREMBLE * 0.5 * rough * wave(59, 1);
  camera.rotateX(TILT * rough * wave(67, 2));
  camera.rotateZ(TILT * rough * wave(53, 3));
}

/** Pasa la vista de la cabina al mundo al empezar a volar con el ratón, y al revés al acabar. */
function handOver(
  controls: FlightControls,
  runtime: GameRuntime,
  input: PlayerInput,
  flown: Flown | null,
  forward: number,
): boolean {
  const isWanted = useSettingsStore.getState().mouseFlight && controls.wants(flown);
  if (isWanted === controls.isActive) return isWanted;
  if (isWanted) {
    controls.start(flown!, forward);
    [input.yaw, input.pitch] = [flown!.course.yaw, Math.max(0, flown!.course.pitch)];
    return true;
  }
  controls.stop();
  // Si ha bajado, la vista ya es respecto al mundo.
  if (!runtime.seat) return false;
  facing.set(...runtime.seat.rotation);
  input.yaw = shortest(input.yaw - heading.setFromQuaternion(facing, 'YXZ').y);
  return false;
}

/** Une entrada, simulación y cámara. Es el único punto que hace avanzar la partida. */
export function PlayerRig({ runtime, spawn }: { runtime: GameRuntime; spawn: Level['spawn'] }) {
  const inputRef = useRef<PlayerInput | null>(null);
  const wasRiding = useRef(false);
  /** Hacia dónde miraba quien ahora lleva el mando de un dron o sigue a una vagoneta. */
  const flight = useRef(new FlightControls());
  const before = useRef<{ yaw: number; pitch: number } | null>(null);

  useEffect(() => {
    const input = new PlayerInput(spawn);
    inputRef.current = input;
    input.setEnabled(isExploring(useSessionStore.getState()));
    const unsubscribe = useSessionStore.subscribe((state, previous) => {
      if (isExploring(state) !== isExploring(previous)) input.setEnabled(isExploring(state));
      if (state.returns !== previous.returns) {
        const { yaw, pitch } = state.destination ?? spawn;
        [input.yaw, input.pitch] = [yaw, pitch];
        wasRiding.current = false;
        before.current = null;
        flight.current.stop();
      }
      if (state.mode === 'explore' && previous.mode === 'build') runtime.player.escapeObstacles();
    });
    return () => {
      unsubscribe();
      input.dispose();
      inputRef.current = null;
    };
  }, [runtime, spawn]);

  useFrame(({ camera, clock }, delta) => {
    const input = inputRef.current;
    if (!input) return;
    const { mode, active, zoom } = useSessionStore.getState();
    const chased = chasedBy(runtime);
    // Al construir la vista es siempre la normal.
    const part = mode === 'explore' ? dampFactor(ZOOM_RESPONSE, delta) : 1;
    setFov(camera, zoomedFov(useSettingsStore.getState().fov, zoom), part);
    // En la portada y en la pausa todo espera, también la simulación.
    if (active) {
      let intent = input.readIntent();
      // Mientras se mira desde fuera, el jugador se queda quieto en su sitio.
      const still = { forward: 0, strafe: 0, jump: false, sprint: false } as const;
      const { flown } = runtime;
      const wasFlying = flight.current.isActive;
      const flies = handOver(flight.current, runtime, input, flown, intent.forward);
      // Recién bajado, no hay cabina que sumar a la vista.
      if (wasFlying && !runtime.seat) wasRiding.current = false;
      if (flies) {
        wasRiding.current = true;
        intent = flight.current.step(delta, intent, flown!, input, input.isLooking);
      }
      const gas = flies ? flight.current.gas : null;
      if (useSessionStore.getState().gas !== gas) useSessionStore.setState({ gas });
      const own = chased ? { ...intent, ...still, yaw: before.current?.yaw ?? intent.yaw } : intent;
      runtime.advance(delta * useSettingsStore.getState().timeScale, own);
    }
    // En construcción la cámara es de BuildCamera.
    if (mode !== 'explore') return;
    if (runtime.piloting !== null || chased) {
      if (!before.current) {
        before.current = { yaw: input.yaw, pitch: input.pitch };
        [input.yaw, input.pitch] = chased ? [0.55, -0.16] : [0, -0.2];
      }
      if (chased) return followSled(runtime, chased, camera, input);
      return followDrone(runtime, camera, input);
    }
    if (before.current) {
      ({ yaw: input.yaw, pitch: input.pitch } = before.current);
      before.current = null;
    }
    const { seat } = runtime;
    if (seat) facing.set(...seat.rotation);
    if ((seat !== null) !== wasRiding.current) {
      wasRiding.current = seat !== null;
      // Dentro, la mirada es respecto al coche; al bajar se sigue mirando hacia el mismo lado.
      if (seat) [input.yaw, input.pitch] = [0, -0.12];
      else input.yaw += heading.setFromQuaternion(facing, 'YXZ').y;
    }
    camera.position.set(...(seat?.position ?? runtime.eye));
    camera.rotation.set(input.pitch, input.yaw, 0, 'YXZ');
    if (!seat) return;
    // Pilotando con el ratón, el horizonte no se inclina: es la cabina la que se mueve.
    if (!flight.current.isActive) camera.quaternion.premultiply(facing);
    const rough = active ? buffetAt(runtime.rideMach) : 0;
    if (rough > 0) tremble(camera, clock.elapsedTime, rough);
  }, UPDATE_FIRST);

  return null;
}
