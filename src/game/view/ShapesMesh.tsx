import type { ReactNode, Ref } from 'react';
import { MeshBasicMaterial, type Mesh } from 'three';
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
  /** No se dibuja, pero sí lo que lleve dentro, como su contorno: lo dibuja otro. */
  hidden?: boolean;
  /** Lo que va con un número mayor se dibuja después. */
  order?: number;
  children?: ReactNode;
}

const HIDDEN = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });

/** Dibuja un conjunto de formas con un material compartido. */
export function ShapesMesh({
  ref,
  shapes,
  materialId,
  transform,
  hidden = false,
  order = 0,
  children,
}: ShapesMeshProps) {
  const materials = useMaterialLibrary();
  const geometry = useShapesGeometry(shapes);
  const { emissiveIntensity, opacity } = getMaterial(materialId).visual;
  return (
    <mesh
      ref={ref}
      geometry={geometry}
      material={hidden ? HIDDEN : materials.get(materialId)}
      position={transform?.position}
      quaternion={transform?.rotation}
      castShadow={!hidden && !emissiveIntensity && opacity === undefined}
      receiveShadow
      renderOrder={order}
    >
      {children}
    </mesh>
  );
}
