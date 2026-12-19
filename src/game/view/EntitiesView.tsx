import { Outlines } from '@react-three/drei';
import { memo, useMemo } from 'react';
import { getPart } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import { useEditorStore } from '@/state/editorStore';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { ShapesMesh } from './ShapesMesh';

/** Memorizado: editar una pieza no vuelve a renderizar las demás. */
const EntityView = memo(function EntityView({ entity }: { entity: EntityRecord }) {
  const { id, type, params, materialId, transform } = entity;
  const shapes = useMemo(() => getPart(type).shapes(params), [type, params]);
  const building = useSessionStore((state) => state.mode === 'build');
  const selected = useEditorStore((state) => state.selection.includes(id));
  return (
    <ShapesMesh shapes={shapes} materialId={materialId} transform={transform}>
      {building && selected && (
        // Sin `screenspace`, Drei mide el grosor en píxeles (su nombre sugiere lo contrario).
        // La clave rehace el contorno cuando cambia la geometría.
        <Outlines key={JSON.stringify(params)} thickness={4} color="#ffd23f" />
      )}
    </ShapesMesh>
  );
});

export function EntitiesView() {
  const entities = useWorldStore((state) => state.world.entities);
  return Object.values(entities).map((entity) => <EntityView key={entity.id} entity={entity} />);
}
