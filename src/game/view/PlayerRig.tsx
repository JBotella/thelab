import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Euler, PerspectiveCamera, Quaternion, Vector3, type Camera } from 'three';
import { dampFactor, lerp, type Vec3 } from '@/core/math';
import { zoomedFov } from '@/game/input/zoom';
import { PlayerInput } from '@/game/input/PlayerInput';
import type { Level } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSettingsStore } from '@/state/settingsStore';
import { isExploring, useSessionStore } from '@/state/sessionStore';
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

/** Une entrada, simulación y cámara. Es el único punto que hace avanzar la partida. */
export function PlayerRig({ runtime, spawn }: { runtime: GameRuntime; spawn: Level['spawn'] }) {
  const inputRef = useRef<PlayerInput | null>(null);
  const wasRiding = useRef(false);
  /** Hacia dónde miraba quien ahora lleva el mando de un dron. */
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
    // Al construir la vista es siempre la normal.
    const part = mode === 'explore' ? dampFactor(ZOOM_RESPONSE, delta) : 1;
    setFov(camera, zoomedFov(useSettingsStore.getState().fov, zoom), part);
    // En la portada y en la pausa todo espera, también la simulación.
    if (active) runtime.advance(delta * useSettingsStore.getState().timeScale, input.readIntent());
    // En construcción la cámara es de BuildCamera.
    if (mode !== 'explore') return;
    if (runtime.piloting !== null) {
      if (!before.current) {
        before.current = { yaw: input.yaw, pitch: input.pitch };
        [input.yaw, input.pitch] = [0, -0.2];
      }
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
    camera.quaternion.premultiply(facing);
    const rough = active ? buffetAt(runtime.rideMach) : 0;
    if (rough > 0) tremble(camera, clock.elapsedTime, rough);
  }, UPDATE_FIRST);

  return null;
}
