import { Outlines } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import type { Mesh } from 'three';
import type { PlacedShape } from '@/core/shapes';
import { getPart } from '@/entities/registry';
import type { EntityId, EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { getMaterial } from '@/materials/catalog';
import { useEditorStore } from '@/state/editorStore';
import { useSessionStore } from '@/state/sessionStore';
import { useIsJammed } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { HotSpots } from './HotSpots';
import { showDents } from './dentLook';
import { sag } from './sag';
import { showWear } from './wear';
import { JAM_COLOR } from './jamColor';
import { ShapesMesh } from './ShapesMesh';
import { useShapesGeometry } from './useShapesGeometry';

const zonesOf = ({ type, params }: EntityRecord) => getPart(type).vehicle?.(params).crumple;

type Meshes = Map<EntityId, Mesh>;

/**
 * Tapa el contorno por dentro de una pieza transparente. Se dibuja después de su líquido, que así se
 * sigue viendo, y antes del contorno.
 */
function InsideMask({ shapes }: { shapes: readonly PlacedShape[] }) {
  return (
    <mesh geometry={useShapesGeometry(shapes)} renderOrder={1}>
      <meshBasicMaterial colorWrite={false} />
    </mesh>
  );
}

interface EntityViewProps {
  entity: EntityRecord;
  /** Donde la pieza apunta su malla, para poder moverla sin pasar por React. */
  meshes: Meshes;
}

/** Memorizado: editar una pieza no vuelve a renderizar las demás. */
const EntityView = memo(function EntityView({ entity, meshes }: EntityViewProps) {
  const { id, type, params, materialId, transform } = entity;
  // Las ruedas de un coche se dibujan aparte: giran.
  const shapes = useMemo(
    () =>
      getPart(type)
        .shapes(params)
        .filter(({ wheel }) => !wheel),
    [type, params],
  );
  const building = useSessionStore((state) => state.mode === 'build');
  const selected = useEditorStore((state) => state.selection.includes(id));
  const jammed = useIsJammed(id);
  const outlined = jammed || (building && selected);
  const clear = getMaterial(materialId).visual.opacity !== undefined;
  const register = useCallback(
    (mesh: Mesh | null) => {
      if (!mesh) return;
      meshes.set(id, mesh);
      return () => void meshes.delete(id);
    },
    [meshes, id],
  );
  return (
    <ShapesMesh
      ref={register}
      shapes={shapes}
      materialId={materialId}
      transform={transform}
      hidden={
        getPart(type).balloon !== undefined ||
        getPart(type).celestial !== undefined ||
        getPart(type).ownLook === true
      }
    >
      {outlined && clear && <InsideMask shapes={shapes} />}
      {outlined && (
        // Sin `screenspace`, Drei mide el grosor en píxeles (su nombre sugiere lo contrario).
        // La clave rehace el contorno cuando cambia la geometría.
        <Outlines
          key={JSON.stringify(params)}
          thickness={4}
          color={jammed ? JAM_COLOR : '#ffd23f'}
          renderOrder={2}
        />
      )}
    </ShapesMesh>
  );
});

export function EntitiesView({ runtime }: { runtime: GameRuntime }) {
  const entities = useWorldStore((state) => state.world.entities);
  const [meshes] = useState<Meshes>(() => new Map());
  const wasActive = useRef(false);

  useFrame(() => {
    const active = runtime.hasActivePieces || runtime.hasWarmPieces || runtime.stowed;
    // Un frame más al detener, para devolver las mallas a su sitio.
    if (!active && !wasActive.current) return;
    wasActive.current = active;
    for (const [id, mesh] of meshes) {
      const pose = runtime.poseOf(id);
      if (!pose) continue;
      mesh.position.set(...pose.position);
      mesh.quaternion.set(...pose.rotation);
      showWear(mesh, runtime.isGone(id), runtime.burnOf(id)?.burnt ?? 0, runtime.glowOf(id));
      sag(mesh, runtime, id);
      const piece = entities[id];
      if (piece && !runtime.cutOf(id)) showDents(mesh, runtime.dentOf(id), () => zonesOf(piece));
    }
  });

  return (
    <>
      {Object.values(entities).map((entity) => (
        <EntityView key={entity.id} entity={entity} meshes={meshes} />
      ))}
      <HotSpots runtime={runtime} meshes={meshes} />
    </>
  );
}
