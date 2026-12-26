import { useMemo } from 'react';
import { create } from 'zustand';
import type { LinkPoint } from '@/editor/linking';
import type { ConnectionKind } from '@/entities/connections';
import type { EntityId, EntityRecord, PartCategory, WorldDocument } from '@/entities/types';
import { mechanismOf } from '@/systems/mechanics/mechanisms';
import { useWorldStore } from './worldStore';

export type Tool = 'select' | 'move' | 'rotate' | 'scale' | 'link';

export const GRID_STEPS = [0.01, 0.05, 0.1, 0.25, 0.5, 1] as const;
export const ANGLE_STEPS = [0.1, 0.5, 1, 5, 15, 45, 90] as const;

type Point = readonly [x: number, y: number];

/** Apartado de la biblioteca con las construcciones que ha guardado el jugador. */
export const MY_BLUEPRINTS = 'blueprints';

interface Framing {
  readonly ids: readonly EntityId[];
  /**
   * Para enseñar algo por primera vez: hacia dónde mirar, en radianes. Incluye el suelo que tiene
   * debajo. Sin esto, la cámara solo se acerca.
   */
  readonly yaw?: number;
}

interface EditorState {
  tool: Tool;
  /** Apartado abierto de la biblioteca. */
  category: PartCategory | typeof MY_BLUEPRINTS;
  /** Componente o construcción que se está colocando (ver placeables.ts); null si nada. */
  placing: string | null;
  /** Se coloca arrastrando desde la biblioteca: se suelta en vez de hacer clic. */
  dragging: boolean;
  /** Se están arrastrando piezas ya colocadas. */
  grabbing: boolean;
  /** Lo que se dibuja: una pieza nueva de un tipo, o una que ya está; null con la hoja cerrada. */
  sketching: { readonly type: string; readonly id: EntityId | null } | null;
  /** Lo que se lleva girado con el gizmo, en grados; null si no se está girando. */
  turning: number | null;
  /** Giro de la pieza que se coloca, en radianes. */
  placingYaw: number;
  selection: readonly EntityId[];
  /** Recuadro de selección en curso, en píxeles de la ventana. */
  selectionBox: { readonly from: Point; readonly to: Point } | null;
  /** Menú del botón derecho: dónde se ha abierto. */
  menu: { readonly x: number; readonly y: number } | null;
  /** Lo que se ha pedido encuadrar; la cámara lo borra al atenderlo. */
  framing: Framing | null;
  /** Unión que crea la herramienta Unir. */
  linkKind: ConnectionKind;
  /** Primer punto elegido; null si aún no hay ninguno. */
  linkStart: LinkPoint | null;
  /** Recipiente que se va a volcar en otro, que falta por señalar. */
  pouring: EntityId | null;
  /** Nombre del borne que señala la herramienta Cable. */
  pointedTerminal: string | null;
  /** Aviso breve para el jugador, por ejemplo por qué no se puede unir. */
  notice: string | null;
  snapping: boolean;
  /** Metros. */
  gridStep: number;
  /** Grados. */
  angleStep: number;
  /** Ejes del gizmo: los del mundo o los de la pieza. */
  space: 'world' | 'local';
}

export const useEditorStore = create<EditorState>()(() => ({
  tool: 'select',
  category: 'construction',
  placing: null,
  dragging: false,
  grabbing: false,
  sketching: null,
  turning: null,
  placingYaw: 0,
  selection: [],
  selectionBox: null,
  menu: null,
  framing: null,
  linkKind: 'weld',
  linkStart: null,
  pouring: null,
  pointedTerminal: null,
  notice: null,
  snapping: true,
  gridStep: 0.05,
  angleStep: 15,
  space: 'world',
}));

export const activeGrid = ({ snapping, gridStep }: EditorState) => (snapping ? gridStep : null);

/** La selección puede nombrar piezas ya borradas; al deshacer vuelven a estar seleccionadas. */
const resolve = (ids: readonly EntityId[], entities: WorldDocument['entities']): EntityRecord[] =>
  ids.flatMap((id) => entities[id] ?? []);

export const getSelected = () =>
  resolve(useEditorStore.getState().selection, useWorldStore.getState().world.entities);

export function useSelected(): EntityRecord[] {
  const selection = useEditorStore((state) => state.selection);
  const entities = useWorldStore((state) => state.world.entities);
  return useMemo(() => resolve(selection, entities), [selection, entities]);
}

const areRunning = (selected: readonly EntityRecord[], world: WorldDocument) =>
  selected.some(({ id }) => mechanismOf(id, world)?.live);

/** Alguna pieza seleccionada pertenece a un mecanismo en marcha: no está donde se construyó. */
export function useSelectionRunning(): boolean {
  const selected = useSelected();
  const world = useWorldStore((state) => state.world);
  return areRunning(selected, world);
}
export const isSelectionRunning = () => areRunning(getSelected(), useWorldStore.getState().world);
