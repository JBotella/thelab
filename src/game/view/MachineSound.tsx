import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { sound } from '@/engine/audio/SoundEngine';
import { getPart } from '@/entities/registry';
import { HAND_TORCH, type GameRuntime } from '@/game/runtime/GameRuntime';
import { useWorldStore } from '@/state/worldStore';
import { boilOf } from '@/systems/chemistry/boil';
import { beatsAt } from '@/systems/engines/strokes';
import { airRoar, buffetAt, leftBehind } from '@/systems/vehicles/sonic';

const INTERVAL = 0.1;
/** rad/s a los que un motor suena del todo; un carro, a 1 m/s. */
const LOUD_SPIN = 30;
/** m a los que un motor se oye a la mitad. */
const HALF_DISTANCE = 4;
/** Un cohete se oye desde mucho más lejos. */
const ROCKET_DISTANCE = 25;
/** Lo que suena un soplete al lado de un cohete. */
const HISS = 0.12;
/** Un líquido que hierve: m a los que se oye a la mitad, y burbujas por segundo. */
const BOIL_DISTANCE = 1.8;
const BURSTS = 16;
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
        return part.drive || part.autopilot || part.trolley || part.spindle?.joint === 'hinge';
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
  const torches = useMemo(
    () =>
      Object.values(entities).filter(
        ({ type, params }) => getPart(type).chemical?.(params).kind === 'torch',
      ),
    [entities],
  );
  const vessels = useMemo(
    () =>
      Object.values(entities).filter(
        ({ type, params }) => getPart(type).chemical?.(params).kind === 'vessel',
      ),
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
      // El tono lo dan sus rpm de verdad: uno de 500 traquetea y uno de 10 000 chilla.
      beats += level * beatsAt(engine.speed);
    }
    sound.setEngines(roar, roar > 0 ? beats / roar : 0);
    const blast = rockets.reduce((sum, { id }) => {
      const power = runtime.isPaused(id) ? 0 : (runtime.rocketOf(id)?.power ?? 0);
      return sum + (power > 0 ? (0.4 + 0.6 * power) * closeness(id, ROCKET_DISTANCE) : 0);
    }, 0);
    // El silbido de los compresores, que sube con las vueltas.
    let [whine, high] = [0, 0];
    for (const { id } of rockets) {
      const pace = runtime.isPaused(id) ? 0 : (runtime.rocketOf(id)?.pace ?? 0);
      const level = pace * closeness(id, ROCKET_DISTANCE);
      whine += level;
      high += level * (300 + 1500 * pace);
    }
    sound.setWhine(whine * (1 - leftBehind(runtime.rideMach)), whine > 0 ? high / whine : 300);
    // Un soplete sopla igual, pero mucho más flojo.
    const hiss = torches.reduce(
      (sum, { id }) => sum + (runtime.flameOf(id) ? HISS * closeness(id) : 0),
      0,
    );
    const mach = runtime.rideMach;
    sound.setRockets(
      blast + hiss + (runtime.flameOf(HAND_TORCH) || runtime.spray ? HISS : 0),
      leftBehind(mach),
    );
    sound.setAirstream(airRoar(mach), buffetAt(mach));
    let [rolls, simmers] = [0, 0];
    for (const vessel of vessels) {
      const mixture = runtime.mixtureOf(vessel);
      if (!mixture) continue;
      const boil = boilOf(mixture, runtime.sizzleOf(vessel.id));
      if (boil.rolling + boil.simmer === 0) continue;
      const near = closeness(vessel.id, BOIL_DISTANCE);
      rolls += boil.rolling * near;
      simmers += boil.simmer * near;
      const bursts = INTERVAL * (BURSTS * boil.rolling + 2 * boil.simmer);
      for (let i = Math.random(); i < bursts; i++) {
        const size = boil.rolling * Math.random();
        sound.bubble(near * (0.25 + 0.75 * boil.rolling), size);
      }
    }
    sound.setBoil(rolls, simmers);
    let loudness = 0;
    let pitched = 0;
    for (const machine of machines) {
      if (!runtime.isActive(machine.id) || getPart(machine.type).engine) continue;
      if (getPart(machine.type).autopilot) {
        // Los rotores de un dron zumban juntos: lo que se oye es el paso de sus palas.
        const blades = runtime
          .piecesWith(machine.id)
          .flatMap(({ id }) => runtime.bladesOf(id) ?? []);
        const spin = blades.reduce((sum, blade) => sum + blade.spin, 0) / (blades.length || 1);
        const share = blades.reduce((sum, blade) => sum + blade.pace, 0) / (blades.length || 1);
        const level = share * 0.7 * closeness(machine.id, 6);
        loudness += level;
        pitched += level * Math.min(260, BASE_PITCH + spin * 0.2);
        continue;
      }
      const pace = getPart(machine.type).trolley
        ? runtime.motionOf(machine.id).speed * LOUD_SPIN
        : runtime.outputSpin(machine.id);
      if (pace < 0.1) continue;
      const level = Math.min(pace / LOUD_SPIN, 1) * closeness(machine.id);
      loudness += level;
      pitched += level * (BASE_PITCH + pace * PITCH_PER_SPIN);
    }
    for (const { at, level: strength, pitch } of runtime.hums) {
      const { x, y, z } = camera.position;
      const away = Math.hypot(at[0] - x, at[1] - y, at[2] - z);
      const level = strength / (1 + (away / (HALF_DISTANCE * 1.5)) ** 2);
      loudness += level;
      pitched += level * pitch;
    }
    sound.setMachines(loudness, loudness > 0 ? pitched / loudness : BASE_PITCH);
  });

  return null;
}
