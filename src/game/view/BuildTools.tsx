import { Grid } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type Mesh, Raycaster, Vector2 } from 'three';
import { toLinkPoint } from '@/editor/linking';
import { placePart, type Placement } from '@/editor/mounting';
import type { SurfaceHit } from '@/editor/placement';
import { createEntity, getEntityShapes } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import {
  addPlacement,
  pickLinkPoint,
  select,
  selectMechanism,
  stopPlacing,
} from '@/state/editorActions';
import { activeGrid, useEditorStore, useSelectionRunning } from '@/state/editorStore';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { Gizmo } from './Gizmo';
import { PlacementGhost } from './PlacementGhost';
import { useSurface } from './useSurface';

/** Píxeles: un movimiento mayor entre pulsar y soltar es un arrastre, no un clic. */
const CLICK_TOLERANCE = 5;
/** Milisegundos entre los dos clics de un doble clic. */
const DOUBLE_CLICK = 350;

/** Selección y colocación con el ratón en el visor. */
export function BuildTools({ runtime }: { runtime: GameRuntime }) {
  const surface = useSurface();
  const get = useThree((state) => state.get);
  const placing = useEditorStore((state) => state.placing);
  const grid = useEditorStore(activeGrid);
  const stopped = useSimulationStore((state) => state.phase === 'stopped');
  const running = useSelectionRunning();
  // Se renueva tras cada colocación: cada pieza necesita su propio identificador.
  const [template, setTemplate] = useState<EntityRecord | null>(null);
  if ((template?.type ?? null) !== placing) setTemplate(placing ? createEntity(placing) : null);
  const shapes = useMemo(
    () => (placing ? getEntityShapes(createEntity(placing)) : null),
    [placing],
  );
  const lastClick = useRef<{ time: number; id: string | null }>({ time: 0, id: null });

  const ghostRef = useRef<Mesh>(null);
  const gizmoGrabbed = useRef(false);
  const raycaster = useRef(new Raycaster());
  /** Cursor en coordenadas normalizadas; null fuera del visor. */
  const cursor = useRef<Vector2 | null>(null);

  const pick = (): SurfaceHit | null => {
    if (!cursor.current) return null;
    raycaster.current.setFromCamera(cursor.current, get().camera);
    const { origin, direction } = raycaster.current.ray;
    return runtime.pick(origin.toArray(), direction.toArray());
  };
  /** Sobre algo en marcha no se construye: no está donde dice el documento. */
  const pickStill = () => {
    const hit = pick();
    return hit?.target && runtime.isActive(hit.target.id) ? null : hit;
  };
  const findPlacement = (): Placement | null => {
    const hit = template && pickStill();
    if (!hit) return null;
    const state = useEditorStore.getState();
    const { entities } = useWorldStore.getState().world;
    const options = { yaw: state.placingYaw, grid: activeGrid(state) };
    return placePart(template, hit, options, Object.values(entities));
  };

  const onPick = (event: PointerEvent) => {
    const state = useEditorStore.getState();
    if (state.tool === 'link' && stopped) {
      const hit = pickStill();
      if (hit) pickLinkPoint(toLinkPoint(hit, activeGrid(state)));
      return;
    }
    const id = pick()?.target?.id ?? null;
    const previous = lastClick.current;
    lastClick.current = { time: event.timeStamp, id };
    const isDouble = id === previous.id && event.timeStamp - previous.time < DOUBLE_CLICK;
    if (id !== null && isDouble) selectMechanism(id);
    else select(id, event.shiftKey);
  };

  const onClick = (event: PointerEvent) => {
    if (!placing) return onPick(event);
    const placement = findPlacement();
    if (!placement) return;
    addPlacement(placement);
    setTemplate(createEntity(placing));
    // Con Mayús se siguen colocando más.
    if (!event.shiftKey || useEditorStore.getState().dragging) stopPlacing();
  };
  const onClickRef = useRef(onClick);
  useEffect(() => {
    onClickRef.current = onClick;
  });

  useEffect(() => {
    const listeners = new AbortController();
    const { signal } = listeners;
    let pressed: PointerEvent | null = null;

    const onDown = (event: PointerEvent) => {
      gizmoGrabbed.current = false;
      pressed = event.button === 0 ? event : null;
      // Suelta el foco de los paneles para que las teclas vuelvan al juego.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    };
    const onMove = (event: PointerEvent) => {
      const { left, top, width, height } = surface.getBoundingClientRect();
      const x = ((event.clientX - left) / width) * 2 - 1;
      const y = 1 - ((event.clientY - top) / height) * 2;
      cursor.current = (cursor.current ?? new Vector2()).set(x, y);
    };
    const onUp = (event: PointerEvent) => {
      const start = pressed;
      pressed = null;
      if (useEditorStore.getState().dragging) {
        onMove(event);
        onClickRef.current(event);
        return;
      }
      if (!start || event.button !== 0 || gizmoGrabbed.current) return;
      const distance = Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY);
      if (distance > CLICK_TOLERANCE) return;
      onMove(event);
      onClickRef.current(event);
    };
    // En captura: antes que el gizmo, que a continuación puede marcar la pulsación como suya.
    surface.addEventListener('pointerdown', onDown, { signal, capture: true });
    surface.addEventListener('pointermove', onMove, { signal });
    surface.addEventListener('pointerup', onUp, { signal });
    surface.addEventListener('pointerleave', () => (cursor.current = null), { signal });
    return () => listeners.abort();
  }, [surface]);

  useFrame(() => {
    const ghost = ghostRef.current;
    if (!ghost) return;
    const transform = findPlacement()?.entity.transform;
    ghost.visible = transform !== undefined;
    if (!transform) return;
    ghost.position.set(...transform.position);
    ghost.quaternion.set(...transform.rotation);
  });

  return (
    <>
      {stopped && grid !== null && (
        <Grid
          position={[0, 0.012, 0]}
          args={[24, 16]}
          cellSize={grid}
          sectionSize={1}
          cellThickness={0.6}
          sectionThickness={1}
          cellColor="#4b6a70"
          sectionColor="#1f5660"
          fadeDistance={22}
        />
      )}
      {shapes ? (
        <PlacementGhost ref={ghostRef} shapes={shapes} />
      ) : (
        stopped && !running && <Gizmo onGrab={() => (gizmoGrabbed.current = true)} />
      )}
    </>
  );
}
