import { TransformControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { Raycaster, Vector2, type Event, type Group } from 'three';
import {
  degToRad,
  multiply,
  quatAround,
  radToDeg,
  subtract,
  type Transform,
  type Vec3,
} from '@/core/math';
import { fineStep, gizmoAxis, snapTurn, Turning } from '@/editor/turning';
import {
  moveEntities,
  pivotOf,
  rotateEntities,
  scaleEntity,
  snapMove,
  snapMoveLocal,
} from '@/editor/transform';
import type { EntityRecord } from '@/entities/types';
import { beginDrag, endDrag, previewEntities, previewMove } from '@/state/editorActions';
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
  /** Al girar: alrededor de qué. */
  readonly turn: { readonly axis: Vec3; readonly turning: Turning } | null;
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
  const angleStep = useEditorStore((state) => (state.snapping ? state.angleStep : null));
  const get = useThree((state) => state.get);
  /** Dónde está el ratón, en píxeles, y si se pulsa Mayús. Se apunta antes de que lo use el gizmo. */
  const mouse = useRef({ x: 0, y: 0, fine: false });
  useEffect(() => {
    const track = ({ clientX, clientY, shiftKey }: PointerEvent) => {
      mouse.current = { x: clientX, y: clientY, fine: shiftKey };
    };
    window.addEventListener('pointermove', track, true);
    window.addEventListener('pointerdown', track, true);
    return () => {
      window.removeEventListener('pointermove', track, true);
      window.removeEventListener('pointerdown', track, true);
    };
  }, []);

  const sight = () => {
    const { camera, gl } = get();
    const { left, top, width, height } = gl.domElement.getBoundingClientRect();
    const { x, y } = mouse.current;
    const at = new Vector2(((x - left) / width) * 2 - 1, 1 - ((y - top) / height) * 2);
    const caster = new Raycaster();
    caster.setFromCamera(at, camera);
    const { origin, direction } = caster.ray;
    return { origin: origin.toArray(), direction: direction.toArray() };
  };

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
    const pivot = pivotOf(selected);
    const around = tool === 'rotate' && gizmoAxis(axis, space === 'local' ? pivot.rotation : null);
    const turn = around ? { axis: around, turning: new Turning(pivot.position, around) } : null;
    turn?.turning.follow(sight(), false);
    dragRef.current = { entities: selected, pivot, turn };
    beginDrag();
  };
  const onChange = () => {
    const proxy = proxyRef.current;
    if (!proxy || !dragRef.current) return;
    const { entities, pivot, turn } = dragRef.current;
    if (tool === 'move') {
      let delta = subtract(proxy.position.toArray(), pivot.position);
      if (grid !== null) {
        const alongOwnAxes = space === 'local' && entities.length === 1;
        delta = alongOwnAxes
          ? snapMoveLocal(pivot.rotation, delta, grid)
          : snapMove(entities, delta, grid);
      }
      const moved = moveEntities(entities, delta);
      if (moved.length === 1) previewMove(moved[0]!, grid);
      else previewEntities(moved);
      // El gizmo acompaña a la pieza ya ajustada, no al cursor.
      const { world } = useWorldStore.getState();
      proxy.position.set(...pivotOf(moved.map(({ id }) => world.entities[id]!)).position);
    } else if (tool === 'rotate') {
      if (!turn) return;
      const { fine } = mouse.current;
      const free = turn.turning.follow(sight(), fine);
      const step = angleStep !== null && fine ? fineStep(angleStep) : angleStep;
      const angle = snapTurn(free, step && degToRad(step));
      useEditorStore.setState({ turning: radToDeg(angle) });
      const by = quatAround(turn.axis, angle);
      previewEntities(rotateEntities(entities, pivot.position, by));
      // El gizmo gira lo mismo que la pieza, no lo que calcula él.
      place(proxy, { position: pivot.position, rotation: multiply(by, pivot.rotation) });
    } else {
      previewEntities([scaleEntity(entities[0]!, proxy.scale.toArray(), grid)]);
    }
  };
  const onReleased = () => {
    dragRef.current = null;
    useEditorStore.setState({ turning: null });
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
        onMouseDown={onGrabbed}
        onObjectChange={onChange}
        onMouseUp={onReleased}
      />
    </>
  );
}
