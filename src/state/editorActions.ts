import { degToRad, ZERO, type Vec3, subtract } from '@/core/math';
import * as history from '@/editor/history';
import {
  cloneFragment,
  duplicate,
  fragmentOf,
  withFragment,
  type Fragment,
} from '@/editor/fragment';
import { linkPoints, throughPulley, type LinkPoint } from '@/editor/linking';
import { dropPieces, movePiece, type PlacementOptions } from '@/editor/mounting';
import { carriedBy, relocate } from '@/editor/carrying';
import { fitGear, gearContacts, keepMeshed, keepTeethApart } from '@/editor/gearing';
import type { SurfaceHit } from '@/editor/placement';
import { combineSelection, type SelectionMode } from '@/editor/selection';
import {
  linkedPieces,
  type ConnectionId,
  type ConnectionKind,
  type ConnectionRecord,
} from '@/entities/connections';
import type { Program } from '@/entities/program';
import { getPart, hasPart } from '@/entities/registry';
import type { Control, EntityId, EntityRecord, WorldDocument, PartParams } from '@/entities/types';
import { controlOf } from '@/systems/electricity/terminals';
import { pulleyOf } from '@/systems/mechanics/ropes';
import { canRun, isGlass, mechanismOf } from '@/systems/mechanics/mechanisms';
import { getSelected, useEditorStore, type Tool } from './editorStore';
import { useSessionStore } from './sessionStore';
import { useSettingsStore } from './settingsStore';
import { isStopped, useSimulationStore } from './simulationStore';
import type { SimulationRules } from '@/entities/simulation';
import { carPiecesOf } from './parking';
import { keepInRoom } from './solidRoom';
import { useWorldStore } from './worldStore';
import { windWarning } from './windmill';

// Todo cambio del mundo pasa por aquí, venga de un atajo, un botón o el visor 3D.

/** Las piezas solo se editan con la simulación detenida. */
function editPieces(change: (state: history.History) => history.History): void {
  if (isStopped()) useWorldStore.setState(change);
}
const { getState: getEditor, setState: setEditor } = useEditorStore;

/** Cambia piezas de sitio o de tamaño sin que atraviesen el escenario: si no caben, no cambia nada. */
function editSolid(
  from: (state: history.History) => WorldDocument,
  change: (world: WorldDocument) => WorldDocument,
  save: typeof history.commit,
): void {
  editPieces((state) => {
    const before = from(state);
    const inside = keepInRoom(before, change(before));
    const after = inside && keepTeethApart(before, inside);
    if (after) return save(state, after);
    setNotice(
      inside
        ? 'Ahí los dientes de dos engranajes se meterían unos en otros: necesitan el mismo módulo y su distancia exacta.'
        : 'Ahí no cabe: el suelo, las paredes y el techo no se pueden atravesar.',
    );
    return state;
  });
}
const now = ({ world }: history.History) => world;
/** Al empezar el arrastre: si no, lo que se mueve con una pieza se iría alejando. */
const atStart = ({ editBase, world }: history.History) => editBase ?? world;

export const hasGearMagnet = () => useSettingsStore.getState().gearMagnet;
export const toggleGearMagnet = () =>
  useSettingsStore.setState(({ gearMagnet }) => ({ gearMagnet: !gearMagnet }));

/** Con el imán, los engranajes que ya engranaban siguen al que cambia de tamaño. */
const followed = (before: WorldDocument, after: WorldDocument) =>
  hasGearMagnet() ? keepMeshed(before, after) : after;

// ---------- Mundo ----------
export function commitEntities(entities: readonly EntityRecord[]): void {
  editSolid(now, (world) => followed(world, history.withEntities(world, entities)), history.commit);
}

/** Una pieza con otra forma, cuyo centro se ha corrido `shift`: sus uniones siguen donde estaban. */
export function commitReshaped(piece: EntityRecord, shift: Vec3): void {
  const moved = (link: ConnectionRecord): ConnectionRecord => ({
    ...link,
    anchorA: link.a === piece.id ? subtract(link.anchorA, shift) : link.anchorA,
    anchorB: link.b === piece.id ? subtract(link.anchorB, shift) : link.anchorB,
  });
  const reshape = (world: WorldDocument): WorldDocument => ({
    ...history.withEntities(world, [piece]),
    connections: Object.fromEntries(
      Object.values(world.connections).map((link) => [link.id, moved(link)]),
    ),
  });
  editSolid(now, reshape, history.commit);
}

export function renameWorld(name: string): void {
  useWorldStore.setState((state) =>
    name === state.world.name ? state : history.commit(state, { ...state.world, name }),
  );
}

export function setGravity(gravity: Vec3): void {
  useWorldStore.setState((state) =>
    history.commit(state, { ...state.world, simulation: { ...state.world.simulation, gravity } }),
  );
}

/** Cambia reglas físicas del laboratorio. Se deshace como cualquier otro cambio. */
export function setRules(rules: Partial<SimulationRules>): void {
  useWorldStore.setState((state) =>
    history.commit(state, { ...state.world, simulation: { ...state.world.simulation, ...rules } }),
  );
}

/** Añade unas piezas nuevas y las deja seleccionadas. */
function addFragment(fragment: Fragment): void {
  editSolid(now, (world) => withFragment(world, fragment), history.commit);
  const { world } = useWorldStore.getState();
  if (!fragment.entities.every(({ id }) => world.entities[id])) return;
  setEditor({ selection: fragment.entities.map(({ id }) => id) });
}

export const addCopyOf = (fragment: Fragment) => addFragment(cloneFragment(fragment));

export function commitConnection(connection: ConnectionRecord): void {
  editPieces((state) => history.commit(state, history.withConnections(state.world, [connection])));
}

/** Vale también en marcha: antes se para lo que unía, y un coche se queda donde está. */
export function removeConnection(id: ConnectionId): void {
  editPieces((state) => {
    const link = state.world.connections[id];
    if (!link) return state;
    const still = linkedPieces(link).reduce(halted, state.world);
    return history.commit(state, history.withoutConnection(still, id));
  });
}

/** El mundo con el mecanismo de una pieza parado: como se construyó, salvo un coche. */
function halted(world: WorldDocument, id: EntityId): WorldDocument {
  const mechanism = mechanismOf(id, world);
  if (!mechanism?.live) return world;
  const car = carPiecesOf(id);
  if (car) return parked(world, car);
  const members = new Set(mechanism.entities.map((entity) => entity.id));
  return { ...world, running: world.running.filter((running) => !members.has(running)) };
}

const RESHAPING: ReadonlySet<Tool> = new Set(['move', 'rotate', 'scale']);

/** Con una herramienta de mover, girar o escalar, el coche seleccionado se apaga donde está. */
export function parkSelected(): void {
  if (!RESHAPING.has(getEditor().tool)) return;
  for (const { id } of getSelected()) {
    const live = mechanismOf(id, useWorldStore.getState().world)?.live;
    const car = live ? carPiecesOf(id) : null;
    if (car) parkVehicle(car);
  }
}

/** El mundo con un coche apagado donde está. `pieces`: las suyas, donde se ven. */
function parked(world: WorldDocument, pieces: readonly EntityRecord[]): WorldDocument {
  const ids = new Set(pieces.map(({ id }) => id));
  const there = history.withEntities(world, pieces);
  const running = world.running.filter((id) => !ids.has(id));
  return { ...(keepInRoom(world, there) ?? there), running };
}

/**
 * Enciende o apaga el mecanismo de una pieza. Vale en cualquier momento, también simulando. Al
 * apagarlo vuelve a donde se construyó, salvo un coche: puede estar a kilómetros.
 */
export function toggleRunning(id: EntityId): void {
  useWorldStore.setState((state) => {
    const { world } = state;
    const mechanism = mechanismOf(id, world);
    if (!mechanism) return state;
    if (mechanism.live) return history.commit(state, halted(world, id));
    warnLooseGears(Object.values(world.entities));
    const { doorOpen } = useSessionStore.getState();
    const warning = windWarning(world.entities[id]!, world, doorOpen);
    if (warning) setNotice(warning);
    return history.commit(state, { ...world, running: [...world.running, id] });
  });
}

/**
 * Un recipiente no se pone en marcha: se usa. Al verterle algo o calentarlo empieza a reaccionar, y
 * sigue así hasta que se deja como al principio. No se deshace: no es un cambio del jugador.
 */
export function stirVessels(ids: readonly EntityId[]): void {
  useWorldStore.setState((state) => {
    const { world } = state;
    const still = ids.filter((id) => world.entities[id] && !mechanismOf(id, world)?.live);
    return still.length === 0
      ? state
      : { ...state, world: { ...world, running: [...world.running, ...still] } };
  });
}

/** La opción que se cambia a pie de una pieza, y cuál tiene; null si no tiene. */
export function swapOf({ type, params }: EntityRecord) {
  const { swaps, params: specs } = getPart(type);
  const spec = specs.find(({ key }) => key === swaps);
  const options = spec?.options;
  return spec && options
    ? { key: spec.key, label: spec.label, options, now: params[spec.key]! }
    : null;
}

/** Lo que retoca una opción es para esa: con otra, todo vuelve a ser como viene. */
const swapped = ({ type, params }: EntityRecord, key: string, value: number): PartParams => ({
  ...params,
  ...Object.fromEntries(getPart(type).params.flatMap((one) => (one.tunes ? [[one.key, 0]] : []))),
  [key]: value,
});

/** Cambia valores de un aparato que se usa, y no se edita: vale también en marcha. */
export function retune(id: EntityId, params: PartParams): void {
  useWorldStore.setState((state) => {
    const entity = state.world.entities[id];
    if (!entity) return state;
    const changed = { ...entity, params: { ...entity.params, ...params } };
    return history.commit(state, history.withEntities(state.world, [changed]));
  });
}

/** Elige una de las opciones que se cambian a pie. */
export function swapTo(id: EntityId, value: number): void {
  const entity = useWorldStore.getState().world.entities[id];
  const swap = entity && swapOf(entity);
  if (swap) retune(id, swapped(entity, swap.key, value));
}

/** Pasa a la siguiente. Vale también en marcha: es un aparato que se usa, no una pieza que se edita. */
export function swapNext(id: EntityId, by: 1 | -1 = 1): void {
  useWorldStore.setState((state) => {
    const entity = state.world.entities[id];
    const swap = entity && swapOf(entity);
    if (!swap) return state;
    const { key, options, now: before } = swap;
    const next = (before + by + options.length) % options.length;
    const changed = { ...entity, params: swapped(entity, key, next) };
    return history.commit(state, history.withEntities(state.world, [changed]));
  });
}

/** Echa un sólido en un recipiente, desde el inspector. */
export function addSolid(id: EntityId, substance: number, grams: number): void {
  stirVessels([id]);
  useSimulationStore.setState({ adding: { id, substance, grams } });
}

/** Lo que solo se usaba, y ha perdido alguna pieza, deja de usarse: vuelve entero. */
export function resetLost(ids: readonly EntityId[]): void {
  useWorldStore.setState((state) => {
    const { world } = state;
    const used = new Set(
      ids.flatMap((id) => {
        const mechanism = mechanismOf(id, world);
        return mechanism?.live && !canRun(mechanism) ? mechanism.entities.map((e) => e.id) : [];
      }),
    );
    if (used.size === 0) return state;
    return { ...state, world: { ...world, running: world.running.filter((id) => !used.has(id)) } };
  });
}

/** Lo que sale de un molde es ya una pieza más, en lugar de las que se han fundido para hacerla. */
export function keepCast(piece: EntityRecord, spent: readonly EntityId[]): void {
  useWorldStore.setState((state) =>
    history.commit(
      state,
      history.withEntities(history.withoutEntities(state.world, spent), [piece]),
    ),
  );
}

/** Empieza a verter el recipiente seleccionado: falta señalar en cuál. */
export function startPouring(): void {
  const [selected] = getSelected();
  if (!selected || !isGlass(selected) || !isStopped()) return;
  setTool('select');
  setEditor({ pouring: selected.id });
}

/** El segundo recipiente: el visor inclina el primero sobre él hasta vaciarlo o llenar este. */
export function pourInto(target: EntityRecord | null | undefined): void {
  const { pouring } = getEditor();
  setEditor({ pouring: null });
  if (!pouring || !target || target.id === pouring) return;
  if (getPart(target.type).chemical?.(target.params).kind !== 'vessel') {
    setNotice(`«${target.name}» no es un recipiente de química.`);
    return;
  }
  stirVessels([pouring, target.id]);
  useSimulationStore.setState({ pouring: { from: pouring, to: target.id } });
}

/**
 * Apaga un coche y lo deja donde está, no donde se construyó: en marcha no se le puede poner ni
 * quitar nada. `pieces`: las suyas, donde se ven. Vale también a mitad de un arrastre.
 */
export function parkVehicle(pieces: readonly EntityRecord[]): void {
  const park = (world: WorldDocument) => parked(world, pieces);
  editPieces((state) =>
    state.editBase
      ? { ...state, world: park(state.world), editBase: park(state.editBase) }
      : history.commit(state, park(state.world)),
  );
}

/** Solo tiene dos posiciones. */
export const isSwitch = ({ min, max, step }: Control) => max - min === step;

// Los mandos se mueven en cualquier momento: accionarlos es parte de probar la máquina.
export const beginControl = () => useWorldStore.setState(history.beginEdit);
export const endControl = () => useWorldStore.setState(history.endEdit);
export function setControl(id: EntityId, value: number): void {
  useWorldStore.setState((state) => {
    const { world } = state;
    if (world.controls[id] === value) return state;
    const entity = world.entities[id];
    // A pie, abrir una bombona ya es usarla.
    const isOpened =
      value > 0 &&
      entity !== undefined &&
      getPart(entity.type).apparatus?.(entity.params).kind === 'bottle' &&
      useSessionStore.getState().mode === 'explore' &&
      !world.running.includes(id);
    const next = {
      ...world,
      controls: { ...world.controls, [id]: value },
      ...(isOpened && { running: [...world.running, id] }),
    };
    return state.editBase ? history.preview(state, next) : history.commit(state, next);
  });
}

export function toggleSwitch(id: EntityId): void {
  const entity = useWorldStore.getState().world.entities[id];
  const control = entity && getPart(entity.type).control;
  if (!control) return;
  const { min, max } = control;
  setControl(id, controlOf(useWorldStore.getState().world, entity) === max ? min : max);
}

/**
 * A pie, encender un interruptor enciende de verdad lo que controla: si el circuito no estaba
 * funcionando, además lo pone en marcha.
 */
export function flipSwitch(id: EntityId): void {
  toggleSwitch(id);
  const { world } = useWorldStore.getState();
  const entity = world.entities[id]!;
  if (controlOf(world, entity) === getPart(entity.type).control?.max) powerOn(id);
}

/** Igual que un interruptor, pero solo mientras se mantiene. */
export function pressButton(id: EntityId): void {
  useSimulationStore.setState({ pressed: id });
  powerOn(id);
}
export const releaseButton = () => useSimulationStore.setState({ pressed: null });

function powerOn(id: EntityId): void {
  const mechanism = mechanismOf(id, useWorldStore.getState().world);
  if (mechanism && !mechanism.live && isStopped() && canRun(mechanism)) toggleRunning(id);
}

export function setProgram(id: EntityId, program: Program): void {
  useWorldStore.setState((state) => {
    const programs = { ...state.world.programs, [id]: program };
    return history.commit(state, { ...state.world, programs });
  });
}

export function deleteSelection(): void {
  const ids = getSelected().map((entity) => entity.id);
  if (ids.length === 0) return;
  editPieces((state) => history.commit(state, history.withoutEntities(state.world, ids)));
}

/** Fija la selección a su sitio, o la suelta si ya lo estaba toda. */
export function toggleAnchored(): void {
  const selected = getSelected();
  const anchored = !selected.every((entity) => entity.anchored);
  commitEntities(selected.map((entity) => ({ ...entity, anchored })));
}

export function duplicateSelection(): void {
  const selected = getSelected();
  if (selected.length === 0 || !isStopped()) return;
  const ids = selected.map(({ id }) => id);
  addFragment(duplicate(fragmentOf(useWorldStore.getState().world, ids)));
}

export const undo = () => editPieces(history.undo);
export const redo = () => editPieces(history.redo);

// Arrastre de un gizmo: se ve en directo y se deshace de una vez.
export const beginDrag = () => editPieces(history.beginEdit);
export const endDrag = () => editPieces(history.endEdit);
export function previewEntities(entities: readonly EntityRecord[]): void {
  editSolid(
    atStart,
    (world) => followed(world, history.withEntities(world, entities)),
    history.preview,
  );
}

/** Hace que un engranaje encaje bien con otro al que toca. */
export function meshGears(id: EntityId, other: EntityId): void {
  const fitted = fitGear(useWorldStore.getState().world, id, other);
  if (fitted) editPieces((state) => history.commit(state, fitted));
  else setNotice('No es posible: harían falta menos de 8 dientes, o más de 120.');
}

const setNotice = (notice: string) => useSessionStore.setState({ notice });

/** Avisa de los engranajes que se pisan: no giran, y la máquina se quedaría a medias sin decir por qué. */
export function warnLooseGears(entities: readonly EntityRecord[]): void {
  const loose = entities.find((entity) =>
    gearContacts(entity, entities).some(({ turns }) => !turns),
  );
  if (loose)
    setNotice(
      `«${loose.name}» pisa a otro engranaje y no puede moverlo. Selecciónalo para arreglarlo.`,
    );
}

/** Arrastre de una sola pieza con las flechas: se monta y se desmonta por el camino. */
export function previewMove(moved: EntityRecord, grid: number | null): void {
  editSolid(atStart, (world) => movePiece(world, moved, grid, hasGearMagnet()), history.preview);
}

// Piezas agarradas con el ratón: se sueltan sobre otras como si fueran nuevas.
export function beginGrab(ids: readonly EntityId[]): void {
  beginDrag();
  setEditor({ selection: ids, grabbing: true, placingYaw: 0 });
}
export function previewDrop(
  id: EntityId,
  ids: readonly EntityId[],
  hit: SurfaceHit,
  options: Omit<PlacementOptions, 'magnet'>,
  /** false: ahí no se puede dejar, y la pieza se queda donde estaba. */
  accept: (world: WorldDocument) => boolean = () => true,
): boolean {
  let accepted = true;
  editPieces((state) => {
    const dropped = dropPieces(state.editBase ?? state.world, id, ids, hit, {
      ...options,
      magnet: hasGearMagnet(),
    });
    accepted = accept(dropped);
    return accepted ? history.preview(state, dropped) : state;
  });
  return accepted;
}
export function endGrab(): void {
  endDrag();
  setEditor({ grabbing: false });
}

// ---------- Herramientas ----------
export function setTool(tool: Tool): void {
  setEditor({ tool, placing: null, linkStart: null, pouring: null, notice: null });
  parkSelected();
}

export const setLinkKind = (linkKind: ConnectionKind) =>
  setEditor({ linkKind, linkStart: null, notice: null });

/** Con un bidón o un motor de gasolina, una manguera; con una pieza de agua, una tubería; con una polea, una correa; si no, un cable. */
export function startCable(): void {
  const [selected] = getSelected();
  const part = selected && getPart(selected.type);
  const isPulley = selected && part?.rotor?.(selected.params).kind === 'pulley';
  startLink(part?.fuel ? 'hose' : part?.hydraulic ? 'pipe' : isPulley ? 'belt' : 'wire');
}

/** Empieza una unión. Una correa sale ya de la polea seleccionada: solo falta pulsar la otra. */
export function startLink(kind: ConnectionKind): void {
  if (!isStopped()) return;
  const [selected] = getSelected();
  setTool('link');
  setLinkKind(kind);
  const isPulley = selected && getPart(selected.type).rotor?.(selected.params).kind === 'pulley';
  if (kind === 'belt' && isPulley) {
    setEditor({ linkStart: { entity: selected.id, point: ZERO, normal: [0, 1, 0] } });
  }
}

/** Herramienta Unir: el primer clic elige un punto y el segundo crea la unión. */
export function pickLinkPoint(point: LinkPoint): void {
  const { linkStart, linkKind } = getEditor();
  const { world } = useWorldStore.getState();
  if (!linkStart) {
    const pulley = point.entity === null ? undefined : world.entities[point.entity];
    if (linkKind === 'rope' && pulley && pulleyOf(pulley)) {
      return setEditor({
        notice: 'Empieza donde se ata la cuerda, o en un tambor. Las poleas van después.',
      });
    }
    return setEditor({ linkStart: point, notice: null });
  }
  // Una cuerda sigue mientras se pulsen poleas.
  const through = linkKind === 'rope' && throughPulley(linkStart, point, world.entities);
  if (through) return setEditor({ linkStart: through, notice: null });
  const result = linkPoints(linkKind, linkStart, point, world);
  if ('error' in result) return setEditor({ linkStart: null, notice: result.error });
  if ('anchor' in result) commitEntities([result.anchor]);
  else {
    const { connection, moved } = result;
    editPieces((state) => {
      const { world } = state;
      const level = moved ? relocate(world, moved, carriedBy(world, [moved.id])) : world;
      return history.commit(state, history.withConnections(level, [connection]));
    });
  }
  const id = 'anchor' in result ? result.anchor.id : result.connection.a;
  setEditor({ linkStart: null, notice: null, selection: [id] });
}

/** Empieza a colocar un componente; repetirlo con el mismo lo cancela. */
export function togglePlacing(key: string): void {
  if (!isStopped()) return;
  // Una pieza a medida se dibuja antes de colocarla.
  if (hasPart(key) && getPart(key).sketch) {
    setEditor({ sketching: { type: key, id: null }, placing: null });
  } else place(getEditor().placing === key ? null : key);
}

/** Lo que sigue al ratón para colocarse; null, nada. */
export const place = (placing: string | null) =>
  setEditor({ placing, dragging: false, placingYaw: 0, pouring: null });

export const startPartDrag = (key: string) =>
  setEditor({ placing: key, dragging: true, placingYaw: 0 });
export const stopPlacing = () => setEditor({ placing: null, dragging: false });

export function rotatePlacing(): void {
  setEditor((state) => ({ placingYaw: state.placingYaw + degToRad(state.angleStep) }));
}

export const toggleSnapping = () => setEditor((state) => ({ snapping: !state.snapping }));
export const toggleSpace = () =>
  setEditor((state) => ({ space: state.space === 'world' ? 'local' : 'world' }));

export const select = (ids: readonly EntityId[], mode: SelectionMode) =>
  setEditor(({ selection }) => ({ selection: combineSelection(selection, ids, mode) }));

/** Acerca la cámara a lo seleccionado. */
export const requestFrame = () => setEditor(({ selection }) => ({ framing: { ids: selection } }));

/** Selecciona unas piezas y las acerca. */
export const showPieces = (ids: readonly EntityId[]) =>
  setEditor({ selection: ids, framing: { ids } });

export const openMenu = (x: number, y: number) => setEditor({ menu: { x, y } });
export const closeMenu = () => setEditor({ menu: null });

/** Selecciona todo el mecanismo de una pieza. */
export function selectMechanism(id: EntityId): void {
  const mechanism = mechanismOf(id, useWorldStore.getState().world);
  if (mechanism) setEditor({ selection: mechanism.entities.map((entity) => entity.id) });
}

/** Cancela lo que haya a medias. Devuelve false si no había nada que cancelar. */
export function cancel(): boolean {
  if (getEditor().menu) {
    closeMenu();
    return true;
  }
  if (getEditor().selectionBox) {
    setEditor({ selectionBox: null });
    return true;
  }
  if (getEditor().grabbing) {
    editPieces(history.cancelEdit);
    setEditor({ grabbing: false });
  } else if (getEditor().pouring) setEditor({ pouring: null });
  else if (getEditor().placing) stopPlacing();
  else if (getEditor().linkStart) setEditor({ linkStart: null });
  else if (getSelected().length > 0) setEditor({ selection: [] });
  else return false;
  return true;
}
