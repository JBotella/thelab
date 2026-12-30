import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { sound } from '@/engine/audio/SoundEngine';
import { RULE_LIMITS, rulesOf } from '@/entities/simulation';
import { weatherOf } from '@/entities/weather';
import { zoneAt } from '@/game/level/zones';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { isExploring, useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';

const INTERVAL = 0.1;
/** Lo que se oye bajo techo. */
const INDOORS = 0.3;

/** Lluvia y viento: fuertes en el patio, apagados dentro. */
export function WeatherSound({ runtime }: { runtime: GameRuntime }) {
  const wait = useRef(0);
  useFrame(({ camera }, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const session = useSessionStore.getState();
    const rules = rulesOf(useWorldStore.getState().world.simulation);
    const here = zoneAt(camera.position.toArray()) === 'yard' ? 1 : INDOORS;
    const heard = isExploring(session) || session.mode === 'build' ? here : 0;
    const { rain } = weatherOf(rules);
    const blow = Math.min(1, runtime.breeze.speed / RULE_LIMITS.wind[1]);
    sound.setWeather(heard * Math.sqrt(rain / RULE_LIMITS.rain[1]), heard * blow);
  });
  useEffect(() => () => sound.setWeather(0, 0), []);
  return null;
}
