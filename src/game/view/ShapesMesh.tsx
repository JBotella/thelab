import type { ReactNode, Ref } from 'react';
import type { Mesh } from 'three';
import type { Transform } from '@/core/math';
import type { PlacedShape } from '@/core/shapes';
import { getMaterial } from '@/materials/catalog';
import { useMaterialLibrary } from './MaterialLibraryContext';
import { useShapesGeometry } from './useShapesGeometry';

interface ShapesMeshProps {
  ref?: Ref<Mesh>;
  shapes: readonly PlacedShape[];
  materialId: string;
  transform?: Transform;
  children?: ReactNode;
}

/** Dibuja un conjunto de formas con un material compartido. */
export function ShapesMesh({ ref, shapes, materialId, transform, children }: ShapesMeshProps) {
  const materials = useMaterialLibrary();
  const geometry = useShapesGeometry(shapes);
  const { emissiveIntensity, opacity } = getMaterial(materialId).visual;
  return (
    <mesh
      ref={ref}
      geometry={geometry}
      material={materials.get(materialId)}
      position={transform?.position}
      quaternion={transform?.rotation}
      castShadow={!emissiveIntensity && opacity === undefined}
      receiveShadow
    >
      {children}
    </mesh>
  );
}
