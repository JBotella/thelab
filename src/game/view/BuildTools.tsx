import { Grid } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toLinkPoint } from '@/editor/linking';
import { aimAtAxle, placePart, type Placement } from '@/editor/mounting';
import { createEntity, getEntityShapes } from '@/entities/registry';
import type { EntityRecord } from '@/entities/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import {
  addPlacement,
  endGrab,
  pickLinkPoint,
  select,
  selectMechanism,
  stopPlacing,
} from '@/state/editorActions';
import { activeGrid, useEditorStore, useSelectionRunning } from '@/state/editorStore';
import { isStopped, useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { Aim } from './Aim';
import { Gizmo } from './Gizmo';
import { Grab } from './Grab';
import { GHOST_COLOR, GHOST_MOUNTED, PlacementGhost, type GhostMesh } from './PlacementGhost';
import { useSurface } from './useSurface';

/** Píxeles: un movimiento mayor entre pulsar y soltar es un arrastre, no un clic. */
const CLICK_TOLERANCE = 5;
/** Milisegundos entre los dos clics de un doble clic. */
const DOUBLE_CLICK = 350;
/** Metros. Con un ajuste más fino, las líneas del suelo serían una mancha. */
const FINEST_LINES = 0.25;

/** Las demás herramientas usan el arrastre para lo suyo. */
function canGrab(): boolean {
  const { tool, placing } = useEditorStore.getState();
  return isStopped() && !placing && (tool === 'select' || tool === 'move');
}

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

  const ghostRef = useRef<GhostMesh>(null);
  const gizmoGrabbed = useRef(false);
  const [aim] = useState(() => new Aim(surface, () => get().camera, runtime));
  const grabRef = useRef<Grab | null>(null);

  const findPlacement = (): Placement | null => {
    const sight = aim.sight();
    const hit = template && aim.pickStill(sight);
    if (!sight || !hit) return null;
    const state = useEditorStore.getState();
    const entities = Object.values(useWorldStore.getState().world.entities);
    const still = entities.filter(({ id }) => !aim.isActive(id));
    const options = { yaw: state.placingYaw, grid: activeGrid(state) };
    return placePart(template, aimAtAxle(template, hit, sight, still), options, entities);
  };

  const onPick = (event: PointerEvent) => {
    const state = useEditorStore.getState();
    if (state.tool === 'link' && stopped) {
      const hit = aim.pickStill(aim.sight());
      if (hit) pickLinkPoint(toLinkPoint(hit, activeGrid(state)));
      return;
    }
    const id = aim.pick(aim.sight())?.target?.id ?? null;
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

    const isDrag = (event: PointerEvent, start: PointerEvent) =>
      Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > CLICK_TOLERANCE;
    const release = () => {
      if (!grabRef.current) return false;
      grabRef.current = null;
      surface.style.cursor = '';
      endGrab();
      return true;
    };

    const onDown = (event: PointerEvent) => {
      gizmoGrabbed.current = false;
      pressed = event.button === 0 ? event : null;
      // Suelta el foco de los paneles para que las teclas vuelvan al juego.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    };
    const onMove = (event: PointerEvent) => {
      aim.track(event);
      if (!pressed || gizmoGrabbed.current || !canGrab() || !isDrag(event, pressed)) return;
      grabRef.current = Grab.start(aim, aim.toScreen(pressed));
      pressed = null;
      if (!grabRef.current) return;
      // Sigue recibiendo el ratón aunque pase por encima de los paneles.
      surface.setPointerCapture(event.pointerId);
      surface.style.cursor = 'grabbing';
    };
    const onUp = (event: PointerEvent) => {
      const start = pressed;
      pressed = null;
      if (release()) return;
      if (useEditorStore.getState().dragging) {
        onMove(event);
        onClickRef.current(event);
        return;
      }
      if (!start || event.button !== 0 || gizmoGrabbed.current) return;
      if (isDrag(event, start)) return;
      onMove(event);
      onClickRef.current(event);
    };
    // En captura: antes que el gizmo, que a continuación puede marcar la pulsación como suya.
    surface.addEventListener('pointerdown', onDown, { signal, capture: true });
    surface.addEventListener('pointermove', onMove, { signal });
    surface.addEventListener('pointerup', onUp, { signal });
    surface.addEventListener('pointercancel', release, { signal });
    surface.addEventListener('pointerleave', () => aim.leave(), { signal });
    return () => {
      listeners.abort();
      release();
    };
  }, [surface, aim]);

  useFrame(() => {
    // Con Esc se cancela sin soltar el botón.
    if (useEditorStore.getState().grabbing) grabRef.current?.update();
    const ghost = ghostRef.current;
    if (!ghost) return;
    const placement = findPlacement();
    ghost.visible = placement !== null;
    if (!placement) return;
    const { transform } = placement.entity;
    const mounted = typeof placement.connection?.b === 'string';
    ghost.material.color.set(mounted ? GHOST_MOUNTED : GHOST_COLOR);
    ghost.position.set(...transform.position);
    ghost.quaternion.set(...transform.rotation);
  });

  return (
    <>
      {stopped && grid !== null && (
        <Grid
          position={[0, 0.012, 0]}
          args={[24, 16]}
          cellSize={Math.max(grid, FINEST_LINES)}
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
