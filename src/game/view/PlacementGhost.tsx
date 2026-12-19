import type { Ref } from 'react';
import type { Mesh } from 'three';
import type { PlacedShape } from '@/core/shapes';
import { useShapesGeometry } from './useShapesGeometry';

interface PlacementGhostProps {
  shapes: readonly PlacedShape[];
  ref: Ref<Mesh>;
}

/** Vista previa translúcida. Su posición la actualiza BuildTools en cada frame. */
export function PlacementGhost({ shapes, ref }: PlacementGhostProps) {
  const geometry = useShapesGeometry(shapes);
  return (
    <mesh ref={ref} geometry={geometry} visible={false}>
      <meshStandardMaterial color="#ffd23f" transparent opacity={0.55} depthWrite={false} />
    </mesh>
  );
}
