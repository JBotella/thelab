import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from '@/state/sessionStore';
import { timeFlow } from './timeFlow';

const INTERVAL = 0.5;

/** Publica métricas dos veces por segundo, solo mientras el panel F3 está visible. */
export function StatsProbe({ runtime }: { runtime: GameRuntime }) {
  const sample = useRef({ time: 0, frames: 0 });
  useFrame(({ gl }) => {
    const current = sample.current;
    current.time += timeFlow.real;
    current.frames++;
    if (current.time < INTERVAL) return;
    if (useSessionStore.getState().statsVisible) {
      const { calls, triangles } = gl.info.render;
      useSessionStore.setState({
        stats: {
          fps: Math.round(current.frames / current.time),
          drawCalls: calls,
          triangles,
          position: runtime.player.position,
        },
      });
    }
    current.time = current.frames = 0;
  });
  return null;
}
