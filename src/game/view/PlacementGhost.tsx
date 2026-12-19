import type { Ref } from 'react';
import type { BufferGeometry, Mesh, MeshStandardMaterial } from 'three';
import type { PlacedShape } from '@/core/shapes';
import { useShapesGeometry } from './useShapesGeometry';

export const GHOST_COLOR = '#ffd23f';
/** Va a quedar unida a la pieza que se señala. */
export const GHOST_MOUNTED = '#43d3e6';

/** Ahí no cabe. */
export const GHOST_FULL = '#ff4d3d';

export type GhostMesh = Mesh<BufferGeometry, MeshStandardMaterial>;

interface PlacementGhostProps {
  shapes: readonly PlacedShape[];
  ref: Ref<GhostMesh>;
}

/** Vista previa translúcida. Su posición y su color los actualiza BuildTools en cada frame. */
export function PlacementGhost({ shapes, ref }: PlacementGhostProps) {
  const geometry = useShapesGeometry(shapes);
  return (
    <mesh ref={ref} geometry={geometry} visible={false}>
      <meshStandardMaterial color={GHOST_COLOR} transparent opacity={0.55} depthWrite={false} />
    </mesh>
  );
}
