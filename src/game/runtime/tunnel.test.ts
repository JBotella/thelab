import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHistory } from '@/editor/history';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { TUNNEL, TUNNEL_SPOT } from '@/game/level/windTunnel';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import {
  changeTunnelSpeed,
  nextModel,
  tiltModel,
  tunnelPieces,
  tunnelSettings,
  useTunnel,
} from '@/state/tunnel';
import { useWorldStore } from '@/state/worldStore';
import { GameRuntime } from './GameRuntime';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
let game: GameRuntime;
let stop = () => {};

beforeEach(async () => {
  const world: WorldDocument = {
    ...createStarterWorld(),
    ...{ entities: {}, connections: {}, controls: {}, programs: {}, running: [] },
  };
  useWorldStore.setState(createHistory(world));
  useTunnel.setState({ angle: 0, now: null, previous: null });
  game = await GameRuntime.create(createWorkshop(), world);
  const unsubscribe = useWorldStore.subscribe((state) => game.sync(state.world));
  stop = () => {
    unsubscribe();
    game.dispose();
  };
});
afterEach(() => stop());

const run = (seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) game.advance(1 / 60, STILL);
};
const poseOf = (id: EntityRecord['id']) => game.poseOf(id);
const inside = () => tunnelPieces(poseOf);
/** Pone el modelo con ese nombre, y lo mide a esos m/s. */
function measure(name: string, speed = 30) {
  for (let i = 0; i < 12 && inside()[0]?.name !== name; i++) {
    nextModel(poseOf);
    run(0.05);
  }
  expect(inside()[0]?.name).toBe(name);
  game.airflow = speed;
  game.lookInTunnel(inside(), TUNNEL.x + 0.013, 60, 24);
  return game.tunnelReading(inside())!;
}

describe('túnel de viento', () => {
  it('cada forma da un coeficiente parecido al de los libros', () => {
    const [ball, cube, tip, blunt, edge] = [
      'Bola',
      'Cubo',
      'Cono, de punta',
      'Cono, de culo',
      'Plancha de canto',
    ].map((name) => measure(name));
    expect(ball!.coefficient).toBeGreaterThan(0.4);
    expect(ball!.coefficient).toBeLessThan(0.55);
    expect(ball!.area).toBeCloseTo(Math.PI / 4, 1);
    expect(cube!.coefficient).toBeGreaterThan(0.85);
    expect(tip!.drag).toBeLessThan(blunt!.drag);
    expect(edge!.drag).toBeLessThan(cube!.drag / 8);
    for (const one of [ball, cube, tip]) expect(Math.abs(one!.lift)).toBeLessThan(1);
  });

  it('al doble de viento, cuatro veces más freno', () => {
    const [slow, fast] = [measure('Cubo', 15), measure('Cubo', 30)];
    expect(fast.drag / slow.drag).toBeCloseTo(4, 3);
    expect(measure('Cubo', 0).drag).toBe(0);
  });

  it('cerca de la velocidad del sonido frena más que el cuadrado', () => {
    const sound = game.soundSpeed!;
    const [slow, fast] = [measure('Cubo', sound * 0.25), measure('Cubo', sound * 0.97)];
    expect(slow.mach).toBeCloseTo(0.25, 5);
    expect(fast.coefficient / slow.coefficient).toBeGreaterThan(1.5);
  });

  it('su velocidad máxima se elige, y el viento no la pasa', () => {
    const turn = (label: string, to: number) => {
      const one = tunnelSettings().find((knob) => knob.label === label)!;
      if (one.kind === 'range') one.set(to);
    };
    turn('Velocidad máxima', 5000);
    expect(useTunnel.getState().most).toBe(1200);
    turn('Viento', 5000);
    expect(useTunnel.getState().speed).toBe(1200);
    changeTunnelSpeed(1);
    expect(useTunnel.getState().speed).toBe(1200);
    turn('Velocidad máxima', 400);
    expect(useTunnel.getState().speed).toBe(400);
  });

  it('un ala sube más al levantarla, hasta que entra en pérdida', () => {
    const flat = measure('Ala');
    expect(flat.lift).toBeGreaterThan(flat.drag * 4);
    expect(flat.stalled).toBe(false);
    for (let i = 0; i < 1; i++) tiltModel(poseOf, 1);
    run(0.05);
    const raised = measure('Ala');
    expect(raised.lift).toBeGreaterThan(flat.lift * 1.1);
    for (let i = 0; i < 4; i++) tiltModel(poseOf, 1);
    run(0.05);
    const steep = measure('Ala');
    expect(steep.stalled).toBe(true);
    expect(steep.lift).toBeLessThan(raised.lift);
    expect(steep.drag).toBeGreaterThan(raised.drag * 2);
  });

  it('se lleva lo que está suelto, y fuera del túnel no sopla', () => {
    const box = (x: number) =>
      createEntity('primitive.box', {
        anchored: false,
        materialId: 'foam',
        params: { width: 0.4, height: 0.4, depth: 0.4 },
        transform: { position: [x, 0.33, TUNNEL_SPOT.z], rotation: [0, 0, 0, 1] },
      });
    const [here, away] = [box(TUNNEL.x), box(TUNNEL.x + 7)];
    useWorldStore.setState((state) => ({
      world: { ...state.world, entities: { [here.id]: here, [away.id]: away } },
    }));
    game.setPhase('running');
    run(0.5);
    const before = game.poseOf(away.id)!.position;
    game.airflow = 25;
    run(1.5);
    expect(game.poseOf(here.id)!.position[2]).toBeGreaterThan(TUNNEL_SPOT.z + 1);
    expect(game.poseOf(away.id)!.position[2]).toBeCloseTo(before[2], 1);
    // Lo del jugador no lo quita el botón.
    nextModel(poseOf);
    expect(useWorldStore.getState().world.entities[here.id]).toBeDefined();
  });

  it('el corte tiene la forma de lo que hay', () => {
    measure('Bola');
    const [columns, rows] = [60, 24];
    const solid = game.lookInTunnel(inside(), TUNNEL.x + 0.013, columns, rows);
    const cell = ((TUNNEL.to - TUNNEL.from) / columns) * ((TUNNEL.top - TUNNEL.floor) / rows);
    const area = solid.reduce((sum, one) => sum + one, 0) * cell;
    expect(area).toBeGreaterThan(0.6);
    expect(area).toBeLessThan(1);
  });
});
