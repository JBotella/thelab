import { beforeEach, describe, expect, it } from 'vitest';
import type { Vec3 } from '@/core/math';
import { withFragment } from '@/editor/fragment';
import { createHistory } from '@/editor/history';
import { placePart } from '@/editor/mounting';
import { placeFragment } from '@/editor/placeFragment';
import { connectionFrame } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import { createSampleMachine } from '@/game/level/sampleMachine';
import { createStarterWorld } from '@/game/level/starterWorld';
import { CLIPBOARD, copySelection, cutSelection, paste } from './clipboard';
import { addCopyOf, undo } from './editorActions';
import { useEditorStore } from './editorStore';
import { findPlaceable } from './placeables';
import { useSimulationStore } from './simulationStore';
import { useWorldStore } from './worldStore';

const machine = { ...createSampleMachine([0, 0, 0]), controls: {}, programs: {} };
const world = () => useWorldStore.getState().world;
const pieces = () => Object.keys(world().entities).length;
const links = () => Object.keys(world().connections).length;
const placing = () => useEditorStore.getState().placing;

beforeEach(() => {
  const empty = { ...createStarterWorld(), entities: {}, connections: {} };
  useWorldStore.setState(createHistory(withFragment(empty, machine)));
  useEditorStore.setState({ selection: machine.entities.map(({ id }) => id), placing: null });
  useSimulationStore.setState({ phase: 'stopped' });
});

describe('copiar y pegar', () => {
  it('lo copiado se pega con sus uniones las veces que se quiera', () => {
    const [before, linked] = [pieces(), links()];
    copySelection();
    expect(placing()).toBeNull();
    paste();
    expect(placing()).toBe(CLIPBOARD);
    addCopyOf(findPlaceable(CLIPBOARD)!.build());
    addCopyOf(findPlaceable(CLIPBOARD)!.build());
    expect(pieces()).toBe(before * 3);
    expect(links()).toBe(linked * 3);
  });

  it('cortar quita las piezas, se puede deshacer y se pueden pegar aunque ya no estén', () => {
    const before = pieces();
    cutSelection();
    expect(pieces()).toBe(0);
    paste();
    expect(findPlaceable(placing()!)!.build().entities).toHaveLength(before);
    undo();
    expect(pieces()).toBe(before);
  });

  it('un eje copiado sale con una sola unión al suelo, donde se pega', () => {
    const point: Vec3 = [3, 0, 2];
    const { entity, connection } = placePart(
      createEntity('mechanics.axle'),
      { target: null, point: [0, 0, 0], normal: [0, 1, 0] },
      { yaw: 0, grid: null },
      [],
    );
    const axle = { entities: [entity], connections: [connection!], controls: {}, programs: {} };
    const empty = { ...createStarterWorld(), entities: {}, connections: {} };
    useWorldStore.setState(createHistory(withFragment(empty, axle)));
    useEditorStore.setState({ selection: [entity.id] });
    copySelection();
    const copy = findPlaceable(CLIPBOARD)!.build();
    const hit = { target: null, point, normal: [0, 1, 0] as Vec3 };
    addCopyOf(placeFragment(copy, hit, { yaw: 0, grid: null, scale: 1 }, [entity]).fragment);
    expect(pieces()).toBe(2);
    expect(links()).toBe(2);
    const pasted = Object.values(world().connections).find(({ a }) => a !== entity.id)!;
    const { anchor } = connectionFrame(pasted, world().entities[pasted.a]!);
    expect([anchor[0], anchor[2]]).toEqual([3, 2]);
  });

  it('con la simulación en marcha se puede copiar, pero ni cortar ni pegar', () => {
    const before = pieces();
    useSimulationStore.setState({ phase: 'running' });
    copySelection();
    cutSelection();
    paste();
    expect(pieces()).toBe(before);
    expect(placing()).toBeNull();
  });
});
