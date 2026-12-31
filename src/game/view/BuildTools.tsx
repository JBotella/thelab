import { Grid } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import { toLinkPoint } from '@/editor/linking';
import { shapesOf } from '@/editor/fragment';
import { placesAlong, powersVehicle } from '@/editor/mounting';
import type { SurfaceHit } from '@/editor/placement';
import { aimFragment, placeFragment } from '@/editor/placeFragment';
import { selectionMode } from '@/editor/selection';
import { toTerminalPoint } from '@/editor/wiring';
import { isLineKind } from '@/entities/connections';
import { ROOM, YARD, YARD_CENTER_X } from '@/game/level/dimensions';
import type { Level } from '@/game/level/types';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import {
  addCopyOf,
  hasGearMagnet,
  parkSelected,
  pickLinkPoint,
  pourInto,
  select,
  selectMechanism,
  stopPlacing,
} from '@/state/editorActions';
import { activeGrid, useEditorStore, useSelectionRunning } from '@/state/editorStore';
import { findPlaceable } from '@/state/placeables';
import { toggleDoor, toggleGate, useSessionStore } from '@/state/sessionStore';
import { useSimulationStore } from '@/state/simulationStore';
import { useWorldStore } from '@/state/worldStore';
import { Aim } from './Aim';
import { CableTool } from './CableTool';
import { SpindleHints } from './SpindleHints';
import { insideNotice } from './insideNotice';
import { Gizmo } from './Gizmo';
import {
  GHOST_COLOR,
  GHOST_FULL,
  GHOST_MOUNTED,
  PlacementGhost,
  type GhostMesh,
} from './PlacementGhost';
import { usePointerGestures } from './usePointerGestures';
import { useSurface } from './useSurface';

/** Milisegundos entre los dos clics de un doble clic. */
const DOUBLE_CLICK = 350;
/** Metros. Con un ajuste más fino, las líneas del suelo serían una mancha. */
const FINEST_LINES = 0.25;

/** Suelos con cuadrícula. Centros enteros, para que las líneas coincidan. */
const GROUNDS: readonly { at: readonly [x: number, z: number]; size: [number, number] }[] = [
  { at: [0, 0], size: [ROOM.width, ROOM.depth] },
  { at: [YARD_CENTER_X, 24], size: [YARD.right - YARD.left, 28] },
  // Los laboratorios y el almacén: las paredes que los separan tapan lo que sobra.
  { at: [4, -13], size: [31, 8] },
  { at: [16, 0], size: [6, ROOM.depth] },
];

/** Selección y colocación con el ratón en el visor. */
export function BuildTools({ level, runtime }: { level: Level; runtime: GameRuntime }) {
  const surface = useSurface();
  const get = useThree((state) => state.get);
  const placing = useEditorStore((state) => state.placing);
  const grid = useEditorStore(activeGrid);
  const stopped = useSimulationStore((state) => state.phase === 'stopped');
  const running = useSelectionRunning();
  const template = useMemo(
    () => (placing === null ? null : (findPlaceable(placing)?.build() ?? null)),
    [placing],
  );
  const shapes = useMemo(() => template && shapesOf(template.entities), [template]);
  const lastClick = useRef<{ time: number; id: string | null }>({ time: 0, id: null });

  const ghostRef = useRef<GhostMesh>(null);
  const gizmoGrabbed = useRef(false);
  const [aim] = useState(() => new Aim(surface, () => get().camera, runtime, level));

  const findPlacement = () => {
    const sight = aim.sight();
    if (template?.entities.length === 1 && powersVehicle(template.entities[0]!)) aim.park(sight);
    const hit = template && aim.pickPlace(sight);
    if (!sight || !hit) return null;
    const state = useEditorStore.getState();
    const entities = Object.values(useWorldStore.getState().world.entities);
    const still = entities.filter(({ id }) => !aim.isActive(id));
    const aimed = aimFragment(template, hit, sight, still);
    const options = {
      yaw: state.placingYaw,
      grid: activeGrid(state),
      scale: aim.scaleAt(aimed.point, template.entities),
      magnet: hasGearMagnet(),
      viewer: aim.toViewer(),
    };
    const tryAt = (place: SurfaceHit) => {
      const placement = placeFragment(template, place, options, entities);
      const { entities: pieces, connections } = placement.fragment;
      return { ...placement, inside: aim.overlapOf(pieces, connections) };
    };
    const wanted = tryAt(aimed);
    if (!wanted.inside || template.entities.length > 1) return wanted;
    for (const place of placesAlong(template.entities[0]!, aimed, entities)) {
      const found = tryAt(place);
      if (!found.inside && !found.full) return found;
    }
    return wanted;
  };

  const onPick = (event: PointerEvent) => {
    const state = useEditorStore.getState();
    if (state.tool === 'link' && stopped) {
      aim.park(aim.sight());
      if (isLineKind(state.linkKind)) {
        const found = aim.pickTerminal(state.linkKind);
        if (found) pickLinkPoint(toTerminalPoint(found.entity, found.terminal, [0, 1, 0]));
        return;
      }
      const hit = aim.pickStill(aim.sight());
      const grid = activeGrid(state);
      if (hit) pickLinkPoint(toLinkPoint(hit, grid && grid * aim.scaleAt(hit.point)));
      return;
    }
    const hit = aim.pick(aim.sight());
    if (state.pouring) return pourInto(hit?.target);
    const id = hit?.target?.id ?? null;
    const previous = lastClick.current;
    lastClick.current = { time: event.timeStamp, id };
    const isDouble = id === previous.id && event.timeStamp - previous.time < DOUBLE_CLICK;
    if (hit?.onDoor && isDouble) toggleDoor();
    else if (hit?.onGate && isDouble) toggleGate();
    else if (id !== null && isDouble) selectMechanism(id);
    else select(id === null ? [] : [id], selectionMode(event));
    parkSelected();
  };

  const onClick = (event: PointerEvent) => {
    if (!placing) return onPick(event);
    const placement = findPlacement();
    if (!placement) return;
    if (placement.full) {
      useSessionStore.setState({ notice: 'En ese eje no cabe nada más: alárgalo o quita algo.' });
      return;
    }
    if (placement.inside) {
      useSessionStore.setState({ notice: insideNotice(placement.inside.id) });
      return;
    }
    addCopyOf(placement.fragment);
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
    const { frame, factor, mounted, full, inside } = placement;
    const blocked = full || inside !== null;
    ghost.material.color.set(blocked ? GHOST_FULL : mounted ? GHOST_MOUNTED : GHOST_COLOR);
    ghost.position.set(...frame.position);
    ghost.quaternion.set(...frame.rotation);
    ghost.scale.setScalar(factor);
  });

  return (
    <>
      {stopped &&
        grid !== null &&
        GROUNDS.map(({ at: [x, z], size }) => (
          <Grid
            key={`${x},${z}`}
            position={[x, 0.012, z]}
            args={size}
            cellSize={Math.max(grid, FINEST_LINES)}
            sectionSize={1}
            cellThickness={0.6}
            sectionThickness={1}
            cellColor="#4b6a70"
            sectionColor="#1f5660"
            fadeDistance={22}
          />
        ))}
      <CableTool aim={aim} />
      {shapes ? (
        <>
          <PlacementGhost ref={ghostRef} shapes={shapes} />
          <SpindleHints placing={template!.entities} />
        </>
      ) : (
        stopped && !running && <Gizmo onGrab={() => (gizmoGrabbed.current = true)} />
      )}
    </>
  );
}
