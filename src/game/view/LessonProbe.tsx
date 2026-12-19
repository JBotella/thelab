import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { checkLesson } from '@/state/lessonStore';

const INTERVAL = 0.25;

/** Comprueba en el laboratorio lo que pide la lección abierta, si hay alguna. */
export function LessonProbe({ runtime }: { runtime: GameRuntime }) {
  const wait = useRef(0);
  useFrame((_, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    checkLesson(runtime);
  });
  return null;
}
