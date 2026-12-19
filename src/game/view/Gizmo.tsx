import { TransformControls } from '@react-three/drei';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { Event, Group } from 'three';
import { degToRad, invert, multiply, subtract, type Transform } from '@/core/math';
import {
  moveEntities,
  pivotOf,
  rotateEntities,
  scaleEntity,
  snapMove,
  snapMoveLocal,
} from '@/editor/transform';
import { alignGear } from '@/editor/mounting';
import type { EntityRecord } from '@/entities/types';
import { beginDrag, endDrag, previewEntities } from '@/state/editorActions';
import { activeGrid, useEditorStore, useSelected } from '@/state/editorStore';
import { useWorldStore } from '@/state/worldStore';

const CONTROL_MODES = { move: 'translate', rotate: 'rotate', scale: 'scale' } as const;

/**
 * Tiradores de giro libre de Three.js. Se ignoran: dan ángulos imposibles de controlar y tapan
 * la pieza, que así se puede seguir seleccionando.
 */
const FREE_ROTATION = new Set(['E', 'XYZE']);

interface Drag {
  readonly entities: readonly EntityRecord[];
  readonly pivot: Transform;
}

function place(proxy: Group | null, { position, rotation }: Transform) {
  proxy?.position.set(...position);
  proxy?.quaternion.set(...rotation);
  proxy?.scale.setScalar(1);
}

/**
 * Los controles de Three.js manejan un objeto auxiliar invisible. Cada cambio suyo se traduce
 * a operaciones sobre los datos, siempre a partir del estado al empezar el arrastre.
 */
export function Gizmo({ onGrab }: { onGrab: () => void }) {
  const proxyRef = useRef<Group>(null);
  const dragRef = useRef<Drag | null>(null);
  const selected = useSelected();
  const tool = useEditorStore((state) => state.tool);
  const space = useEditorStore((state) => state.space);
  const grid = useEditorStore(activeGrid);
  const angle = useEditorStore((state) => (state.snapping ? degToRad(state.angleStep) : null));

  useLayoutEffect(() => {
    if (!dragRef.current && selected.length > 0) place(proxyRef.current, pivotOf(selected));
  }, [selected]);

  // Escalar un grupo deformaría las piezas giradas: solo se escala de una en una.
  const usable = tool === 'scale' ? selected.length === 1 : selected.length > 0;
  if (tool === 'select' || tool === 'link' || !usable) return <group ref={proxyRef} />;

  const onGrabbed = (event?: Event) => {
    const { axis } = (event as unknown as { target: { axis: string } }).target;
    if (FREE_ROTATION.has(axis)) return;
    onGrab();
    dragRef.current = { entities: selected, pivot: pivotOf(selected) };
    beginDrag();
  };
  const onChange = () => {
    const proxy = proxyRef.current;
    if (!proxy || !dragRef.current) return;
    const { entities, pivot } = dragRef.current;
    if (tool === 'move') {
      let delta = subtract(proxy.position.toArray(), pivot.position);
      if (grid !== null) {
        const alongOwnAxes = space === 'local' && entities.length === 1;
        delta = alongOwnAxes
          ? snapMoveLocal(pivot.rotation, delta, grid)
          : snapMove(entities, delta, grid);
      }
      let moved = moveEntities(entities, delta);
      if (grid !== null && moved.length === 1) {
        const others = Object.values(useWorldStore.getState().world.entities);
        moved = [alignGear(moved[0]!, others, true)];
      }
      previewEntities(moved);
      // El gizmo acompaña a la pieza ya ajustada, no al cursor.
      proxy.position.set(...pivotOf(moved).position);
    } else if (tool === 'rotate') {
      const turn = multiply(proxy.quaternion.toArray(), invert(pivot.rotation));
      previewEntities(rotateEntities(entities, pivot.position, turn));
    } else {
      previewEntities([scaleEntity(entities[0]!, proxy.scale.toArray(), grid)]);
    }
  };
  const onReleased = () => {
    dragRef.current = null;
    endDrag();
    place(proxyRef.current, pivotOf(selected));
  };

  return (
    <>
      <group ref={proxyRef} />
      <TransformControls
        object={proxyRef as RefObject<Group>}
        mode={CONTROL_MODES[tool]}
        space={space}
        size={0.85}
        rotationSnap={angle}
        onMouseDown={onGrabbed}
        onObjectChange={onChange}
        onMouseUp={onReleased}
      />
    </>
  );
}
