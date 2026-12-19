import type { ReactNode } from 'react';
import type { Transform } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { getMaterial } from '@/materials/catalog';
import { useMaterialLibrary } from './MaterialLibraryContext';
import { useShapesGeometry } from './useShapesGeometry';

interface ShapesMeshProps {
  shapes: readonly PlacedShape[];
  materialId: string;
  transform?: Transform;
  children?: ReactNode;
}

/** Dibuja un conjunto de formas con un material compartido. */
export function ShapesMesh({ shapes, materialId, transform, children }: ShapesMeshProps) {
  const materials = useMaterialLibrary();
  const geometry = useShapesGeometry(shapes);
  return (
    <mesh
      geometry={geometry}
      material={materials.get(materialId)}
      position={transform?.position}
      quaternion={transform?.rotation}
      castShadow={!getMaterial(materialId).visual.emissiveIntensity}
      receiveShadow
    >
      {children}
    </mesh>
  );
}
