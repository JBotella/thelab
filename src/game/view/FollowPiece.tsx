import { useFrame } from '@react-three/fiber';
import { useRef, type ReactNode } from 'react';
import type { Group } from 'three';
import type { EntityId } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';

interface FollowPieceProps {
  id: EntityId;
  runtime: GameRuntime;
  children: ReactNode;
}

/** Sistema de referencia de una pieza, esté quieta o simulándose. */
export function FollowPiece({ id, runtime, children }: FollowPieceProps) {
  const ref = useRef<Group>(null);
  useFrame(() => {
    const pose = runtime.poseOf(id);
    if (!pose) return;
    ref.current?.position.set(...pose.position);
    ref.current?.quaternion.set(...pose.rotation);
  });
  return <group ref={ref}>{children}</group>;
}
