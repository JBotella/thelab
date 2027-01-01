import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Euler, Quaternion, Vector3, type Group } from 'three';
import { dampFactor, lerp } from '@/core/math';
import { PLAYER } from '@/game/player/Player';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { chasedBy } from '@/state/sled';
import { useSessionStore } from '@/state/sessionStore';
import { shortest } from '@/systems/flight/aim';
import { gaitAt, JUMPING, mix, SITTING, STANDING } from './figure/posture';
import { useFigure } from './figure/useFigure';
import { seesBody } from './thirdPerson';

/** m de la cadera a los ojos, sentado. */
const SEATED = 0.68;
/** 1/s con lo que se vuelve hacia donde anda, y con lo que cambia de postura. */
const TURNS = 10;
const EASES = 12;

/** m de sus ojos a los que ya no se dibuja: se vería por dentro. */
const INSIDE = 0.9;

/** m sobre el suelo de su sombra: por encima de lo que hay pintado en él, o parpadearían. */
const SHADE = 0.022;

const spot = new Vector3();
const facing = new Quaternion();
const lift = new Vector3();
const flat = new Euler();

/** Quien juega, visto desde fuera: en tercera persona, o si la cámara sigue a un dron o a una vagoneta. */
export function AvatarView({ runtime }: { runtime: GameRuntime }) {
  const figure = useFigure();
  const body = useRef<Group>(null);
  const shadow = useRef<Group>(null);
  const motion = useRef({
    at: new Vector3(),
    yaw: 0,
    cycle: 0,
    speed: 0,
    floor: 0,
    posture: STANDING,
  });

  useFrame(({ camera }, delta) => {
    const { current: root } = body;
    if (!root || !shadow.current) return;
    const { seat, eye } = runtime;
    // En una repetición, la cámara puede salir de sus propios ojos.
    const isInside = runtime.replay.isOn && camera.position.distanceTo(spot.set(...eye)) < INSIDE;
    const isApart = runtime.piloting !== null || chasedBy(runtime) !== null || runtime.replay.isOn;
    root.visible =
      useSessionStore.getState().mode === 'explore' &&
      (seesBody() || isApart) &&
      !isInside &&
      !runtime.isSeatTaken;
    const now = motion.current;
    const [x, y, z] = eye;
    const feet = y - PLAYER.eyeHeight;
    const [dx, dz] = [x - now.at.x, z - now.at.z];
    const moved = Math.hypot(dx, dz);
    now.at.set(x, y, z);
    // De un salto así no se llega andando: es un viaje.
    const pace = delta > 0 && moved < 1 ? moved / delta : 0;
    now.speed = lerp(now.speed, seat ? 0 : pace, dampFactor(EASES, delta));
    now.cycle += (moved < 1 ? moved : 0) / gaitAt(now.speed).stride;
    if (runtime.standing) now.floor = feet;
    shadow.current.visible = root.visible && !seat;
    if (!root.visible || !figure) {
      // Al salir de sí mismo, se ve de espaldas.
      now.yaw = flat.setFromQuaternion(camera.quaternion, 'YXZ').y;
      return;
    }
    const wanted = seat ? SITTING : runtime.standing ? STANDING : JUMPING;
    now.posture = mix(now.posture, wanted, dampFactor(EASES, delta));
    // En el aire no se dan pasos.
    figure.pose(delta, now.cycle, runtime.standing && !seat ? now.speed : 0, now.posture);
    if (seat) {
      facing.set(...seat.rotation);
      root.quaternion.copy(facing);
      root.position.set(...seat.position);
      lift.set(0, -SEATED - figure.hips, 0).applyQuaternion(facing);
      root.position.add(lift);
    } else {
      if (now.speed > 0.4 && moved > 0) {
        const heading = Math.atan2(-dx, -dz);
        now.yaw += shortest(heading - now.yaw) * dampFactor(TURNS, delta);
      }
      root.rotation.set(0, now.yaw, 0);
      root.position.set(x, feet, z);
      shadow.current.position.set(x, now.floor + SHADE, z);
    }
  });

  return (
    <>
      <group ref={body} visible={false}>
        {figure && <primitive object={figure.object} />}
      </group>
      {/* Sombra a sus pies: las de verdad solo se recalculan cuando se mueve una máquina. */}
      <group ref={shadow} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.26, 24]} />
          <meshBasicMaterial color="#000000" transparent opacity={0.28} depthWrite={false} />
        </mesh>
      </group>
    </>
  );
}
