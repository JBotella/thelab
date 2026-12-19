import { useEffect, useMemo } from 'react';
import type { Transform } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { buildGeometry } from '@/engine/rendering/geometry';
import { getMaterial } from '@/materials/catalog';
import { useMaterialLibrary } from './MaterialLibraryContext';

interface ShapesMeshProps {
  shapes: readonly PlacedShape[];
  materialId: string;
  transform?: Transform;
}

/** Dibuja un conjunto de formas con un material compartido y libera su geometría al salir. */
export function ShapesMesh({ shapes, materialId, transform }: ShapesMeshProps) {
  const materials = useMaterialLibrary();
  const geometry = useMemo(() => buildGeometry(shapes), [shapes]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh
      geometry={geometry}
      material={materials.get(materialId)}
      position={transform?.position}
      quaternion={transform?.rotation}
      castShadow={!getMaterial(materialId).visual.emissiveIntensity}
      receiveShadow
    />
  );
}
