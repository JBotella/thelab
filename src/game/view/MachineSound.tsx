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
/** Un cohete se oye desde mucho más lejos. */
const ROCKET_DISTANCE = 25;
/** Hz del zumbido de un motor parado y cuánto sube por cada rad/s. */
const BASE_PITCH = 45;
const PITCH_PER_SPIN = 1.8;

/** Explosiones por segundo de un motor de gasolina al ralentí y a tope. */
const IDLE_RATE = 14;
const TOP_RATE = 60;

/** Hace sonar los motores y los carros que se mueven, más fuerte cuanto más cerca. */
export function MachineSound({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const machines = useMemo(
    () =>
      Object.values(entities).filter(({ type }) => {
        const part = getPart(type);
        return part.drive || part.trolley || part.spindle?.joint === 'hinge';
      }),
    [entities],
  );
  const engines = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).engine),
    [entities],
  );
  const rockets = useMemo(
    () => Object.values(entities).filter(({ type }) => getPart(type).rocket),
    [entities],
  );
  const started = useRef(new Set<string>());
  const wait = useRef(0);

  useFrame(({ camera }, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const closeness = (id: string, half = HALF_DISTANCE) => {
      const [x, y, z] = runtime.poseOf(id)?.position ?? camera.position.toArray();
      const away = Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z);
      return 1 / (1 + (away / half) ** 2);
    };
    let roar = 0;
    let beats = 0;
    for (const { id, type, params } of engines) {
      const engine = runtime.engineOf(id);
      if (!engine?.running || runtime.isPaused(id)) {
        // En pausa sigue arrancado.
        if (!engine?.running) started.current.delete(id);
        continue;
      }
      if (!started.current.has(id)) sound.play('ignition');
      started.current.add(id);
      const pace = Math.min(1, engine.speed / getPart(type).engine!(params).speed);
      const level = (0.55 + 0.45 * pace) * closeness(id);
      roar += level;
      beats += level * (IDLE_RATE + (TOP_RATE - IDLE_RATE) * Math.max(0, pace));
    }
    sound.setEngines(roar, roar > 0 ? beats / roar : IDLE_RATE);
    const blast = rockets.reduce((sum, { id }) => {
      const power = runtime.isPaused(id) ? 0 : (runtime.rocketOf(id)?.power ?? 0);
      return sum + (power > 0 ? (0.4 + 0.6 * power) * closeness(id, ROCKET_DISTANCE) : 0);
    }, 0);
    sound.setRockets(blast);
    let loudness = 0;
    let pitched = 0;
    for (const machine of machines) {
      if (!runtime.isActive(machine.id) || getPart(machine.type).engine) continue;
      const pace = getPart(machine.type).trolley
        ? runtime.motionOf(machine.id).speed * LOUD_SPIN
        : runtime.outputSpin(machine.id);
      if (pace < 0.1) continue;
      const level = Math.min(pace / LOUD_SPIN, 1) * closeness(machine.id);
      loudness += level;
      pitched += level * (BASE_PITCH + pace * PITCH_PER_SPIN);
    }
    sound.setMachines(loudness, loudness > 0 ? pitched / loudness : BASE_PITCH);
  });

  return null;
}
