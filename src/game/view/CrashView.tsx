import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { watchesCrash } from '@/game/level/crashTrack';
import { isDummy } from '@/game/runtime/Dummies';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { crashCar, keepCrash, launchCrash, useCrash } from '@/state/crash';
import { useWorldStore } from '@/state/worldStore';
import { mechanismOf } from '@/systems/mechanics/mechanisms';

const INTERVAL = 0.15;

/** Lleva al panel lo que ha notado el maniquí de la pista de choques. */
export function CrashView({ runtime }: { runtime: GameRuntime }) {
  const wait = useRef(0);
  useFrame((_, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    const { isNear, isDue } = useCrash.getState();
    const near = watchesCrash(runtime.eye);
    if (near !== isNear) useCrash.setState({ isNear: near });
    if (isDue) launchCrash(runtime);
    const car = crashCar();
    if (!car) return;
    const pieces = mechanismOf(car.id, useWorldStore.getState().world)?.entities ?? [];
    const dummy = pieces.find(isDummy);
    const record = dummy ? runtime.crashOf(dummy.id) : null;
    if (record && dummy) keepCrash(runtime, record, dummy);
  });
  return null;
}
