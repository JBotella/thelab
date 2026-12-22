import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { sound } from '@/engine/audio/SoundEngine';
import { getPart } from '@/entities/registry';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';

const INTERVAL = 0.1;
/** rad/s a los que un motor suena del todo; un carro, a 1 m/s. */
const LOUD_SPIN = 30;
/** m a los que un motor se oye a la mitad. */
const HALF_DISTANCE = 4;
/** Hz del zumbido de un motor parado y cuánto sube por cada rad/s. */
const BASE_PITCH = 45;
const PITCH_PER_SPIN = 1.8;

/** Hace sonar los motores y los carros que se mueven, más fuerte cuanto más cerca. */
export function MachineSound({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const machines = useMemo(
    () =>
      Object.values(entities).filter(({ type }) => {
        const part = getPart(type);
        return part.drive || part.engine || part.trolley || part.spindle?.joint === 'hinge';
      }),
    [entities],
  );
  const wait = useRef(0);

  useFrame(({ camera }, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    let loudness = 0;
    let pitched = 0;
    for (const machine of machines) {
      if (!runtime.isActive(machine.id)) continue;
      const pace = getPart(machine.type).trolley
        ? runtime.motionOf(machine.id).speed * LOUD_SPIN
        : runtime.outputSpin(machine.id);
      if (pace < 0.1) continue;
      const pose = runtime.poseOf(machine.id);
      const [x, y, z] = pose?.position ?? [camera.position.x, camera.position.y, camera.position.z];
      const away = Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z);
      const level = Math.min(pace / LOUD_SPIN, 1) / (1 + (away / HALF_DISTANCE) ** 2);
      loudness += level;
      pitched += level * (BASE_PITCH + pace * PITCH_PER_SPIN);
    }
    sound.setMachines(loudness, loudness > 0 ? pitched / loudness : BASE_PITCH);
  });

  return null;
}
