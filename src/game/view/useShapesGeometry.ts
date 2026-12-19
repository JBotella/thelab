import { useEffect, useMemo } from 'react';
import type { BufferGeometry } from 'three';
import type { PlacedShape } from '@/core/shapes';
import { buildGeometry } from '@/engine/rendering/geometry';

/** Geometría de unas formas; se libera al cambiar o al desmontar. */
export function useShapesGeometry(shapes: readonly PlacedShape[]): BufferGeometry {
  const geometry = useMemo(() => buildGeometry(shapes), [shapes]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}
