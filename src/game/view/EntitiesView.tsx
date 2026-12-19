import { memo, useMemo } from 'react';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { useWorldStore } from '@/state/worldStore';
import { ShapesMesh } from './ShapesMesh';

/** Memorizado: editar una pieza no vuelve a renderizar las demás. */
const EntityView = memo(function EntityView({ entity }: { entity: EntityRecord }) {
  const { type, params, materialId, transform } = entity;
  const shapes = useMemo(() => getPart(type).shapes(params), [type, params]);
  return <ShapesMesh shapes={shapes} materialId={materialId} transform={transform} />;
});

export function EntitiesView() {
  const entities = useWorldStore((state) => state.world.entities);
  return Object.values(entities).map((entity) => <EntityView key={entity.id} entity={entity} />);
}
