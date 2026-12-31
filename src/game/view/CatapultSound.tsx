import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { Vec3 } from '@/core/math';
import { sound } from '@/engine/audio/SoundEngine';
import { CATAPULT, CATAPULT_FRAME } from '@/game/level/catapult';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import type { TrebuchetPose } from '@/systems/mechanics/trebuchet';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { heardAt } from './heardAt';

const AXLE: Vec3 = [CATAPULT.x, CATAPULT_FRAME.axle, CATAPULT.z];
/** m a los que se oye a la mitad. */
const HALF = 14;
/** rad/s del brazo con los que ya cruje del todo. */
const GROANS = 3;
/** Lo que cruje sin la carga: apenas el balanceo. */
const EASED = 0.3;
/** m/s de la bolsa con los que el aire silba del todo. */
const WHISTLES = 40;
/** rad/s que delatan que se ha soltado, y rad que en una imagen son un salto de la repetición. */
const STARTS = 0.12;
const LEAPS = 0.8;
/** m/s de bajada del contrapeso para que se oiga cuando llega abajo. */
const DROPS = 1;

interface Heed {
  pose: TrebuchetPose | null;
  shot: unknown;
  arms: number;
  isMoving: boolean;
  falls: number;
}

/** Lo que suena la catapulta sale de cómo se mueve: en una repetición lenta, también va lento. */
export function CatapultSound({ runtime }: { runtime: GameRuntime }) {
  const last = useRef<Heed>({ pose: null, shot: null, arms: 0, isMoving: false, falls: 0 });

  useFrame(({ camera }, delta) => {
    const { current: was } = last;
    const { pose: before } = was;
    const pose = runtime.catapultPose;
    const { shot, arms } = runtime.catapult;
    was.pose = pose;
    const session = useSessionStore.getState();
    const isHeard = isExploring(session) || session.mode === 'build';
    const ear = camera.position.toArray();
    const heard = heardAt(AXLE, ear);
    const near = isHeard ? (heard.isWalled ? 0.3 : 1) / (1 + (heard.away / HALF) ** 2) : 0;

    if (arms !== was.arms) {
      // La primera vez ya estaba así al llegar.
      if (was.arms > 0 && isHeard) sound.knock('ratchet', 0.4, HALF, heard);
      Object.assign(was, { arms, isMoving: false, falls: 0 });
    }
    if (shot !== was.shot) {
      was.shot = shot;
      if (shot && isHeard && !runtime.replay.isOn)
        sound.knock('thud', Math.min(1, 0.35 + shot.speed / 80), 60, heardAt(shot.at, ear));
    }
    if (!pose || !before || delta <= 0) return sound.setTimber(0, 0, 0);

    const angle = ({ tip: [x, y] }: TrebuchetPose) => Math.atan2(x, y - CATAPULT_FRAME.axle);
    const turned = Math.abs(
      Math.atan2(Math.sin(angle(pose) - angle(before)), Math.cos(angle(pose) - angle(before))),
    );
    // Armarla, o saltar a otro momento de la repetición, no suena a movimiento.
    if (turned > LEAPS || (before.isReleased && !pose.isReleased)) {
      Object.assign(was, { isMoving: false, falls: 0 });
      return sound.setTimber(0, 0, 0);
    }
    const spin = turned / delta;
    const swings = Math.hypot(pose.load[0] - before.load[0], pose.load[1] - before.load[1]) / delta;
    if (!was.isMoving && !pose.isReleased && spin > STARTS) {
      was.isMoving = true;
      if (isHeard) sound.knock('latch', 0.7, HALF, heard);
    }
    if (pose.isReleased && !before.isReleased && isHeard)
      sound.knock('whip', Math.min(1, 0.3 + swings / 70), HALF * 1.5, heard);
    // El contrapeso, cada vez que llega abajo.
    const falls = (before.weight[1] - pose.weight[1]) / delta;
    if (falls > 0) was.falls = Math.max(was.falls, falls);
    else if (falls < 0) {
      if (was.falls > DROPS && isHeard)
        sound.knock('clonk', Math.min(1, was.falls / 7), HALF, heard);
      was.falls = 0;
    }
    sound.setTimber(
      near * Math.min(1, spin / GROANS) * (pose.isReleased ? EASED : 1),
      18 + Math.min(70, spin * 20),
      near * Math.min(1, swings / WHISTLES) ** 2,
    );
  });

  useEffect(() => () => sound.setTimber(0, 0, 0), []);
  return null;
}
