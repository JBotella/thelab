import { Outlines } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import type { Mesh } from 'three';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { useEditorStore } from '@/state/editorStore';
import { useSessionStore } from '@/state/sessionStore';
import { useWorldStore } from '@/state/worldStore';
import { ShapesMesh } from './ShapesMesh';

type Meshes = Map<EntityId, Mesh>;

interface EntityViewProps {
  entity: EntityRecord;
  /** Donde la pieza apunta su malla, para poder moverla sin pasar por React. */
  meshes: Meshes;
}

/** Memorizado: editar una pieza no vuelve a renderizar las demás. */
const EntityView = memo(function EntityView({ entity, meshes }: EntityViewProps) {
  const { id, type, params, materialId, transform } = entity;
  const shapes = useMemo(() => getPart(type).shapes(params), [type, params]);
  const building = useSessionStore((state) => state.mode === 'build');
  const selected = useEditorStore((state) => state.selection.includes(id));
  const register = useCallback(
    (mesh: Mesh | null) => {
      if (!mesh) return;
      meshes.set(id, mesh);
      return () => void meshes.delete(id);
    },
    [meshes, id],
  );
  return (
    <ShapesMesh ref={register} shapes={shapes} materialId={materialId} transform={transform}>
      {building && selected && (
        // Sin `screenspace`, Drei mide el grosor en píxeles (su nombre sugiere lo contrario).
        // La clave rehace el contorno cuando cambia la geometría.
        <Outlines key={JSON.stringify(params)} thickness={4} color="#ffd23f" />
      )}
    </ShapesMesh>
  );
});

export function EntitiesView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const [meshes] = useState<Meshes>(() => new Map());
  const simulated = useRef(false);

  useFrame(() => {
    const simulating = runtime.phase !== 'stopped';
    // Un frame más al detener, para devolver las mallas a su sitio.
    if (!simulating && !simulated.current) return;
    simulated.current = simulating;
    for (const [id, mesh] of meshes) {
      const pose = runtime.poseOf(id);
      if (!pose) continue;
      mesh.position.set(...pose.position);
      mesh.quaternion.set(...pose.rotation);
    }
  });

  return Object.values(entities).map((entity) => (
    <EntityView key={entity.id} entity={entity} meshes={meshes} />
  ));
}
