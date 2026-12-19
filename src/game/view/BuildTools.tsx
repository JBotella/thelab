import { Grid } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import { toLinkPoint } from '@/editor/linking';
import { aimAtAxle, placePart, type Placement } from '@/editor/mounting';
import { selectionMode } from '@/editor/selection';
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
import { Aim } from './Aim';
import { Gizmo } from './Gizmo';
import { GHOST_COLOR, GHOST_MOUNTED, PlacementGhost, type GhostMesh } from './PlacementGhost';
import { usePointerGestures } from './usePointerGestures';
import { useSurface } from './useSurface';

/** Milisegundos entre los dos clics de un doble clic. */
const DOUBLE_CLICK = 350;
/** Metros. Con un ajuste más fino, las líneas del suelo serían una mancha. */
const FINEST_LINES = 0.25;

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
    else select(id === null ? [] : [id], selectionMode(event));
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
  usePointerGestures(aim, surface, gizmoGrabbed, onClick);

  useFrame(() => {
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
