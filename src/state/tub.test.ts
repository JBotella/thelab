import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHistory } from '@/editor/history';
import { createEntity } from '@/entities/registry';
import type { EntityRecord, WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from '@/game/runtime/GameRuntime';
import { addTo } from '@/game/view/addSolid';
import { stirVessels } from './editorActions';
import { tunerOf } from './rigs';
import { useSimulationStore } from './simulationStore';
import { useTub } from './tub';
import { useWorldStore } from './worldStore';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
let game: GameRuntime;
let tub: EntityRecord;
let stop = () => {};
beforeEach(async () => {
  tub = createEntity('chemistry.tub', { anchored: true, transform: { position: [0, 0.18, 0] } });
  const world: WorldDocument = {
    ...createStarterWorld(),
    ...{ entities: { [tub.id]: tub }, connections: {}, controls: {}, programs: {}, running: [] },
  };
  useWorldStore.setState(createHistory(world));
  game = await GameRuntime.create(createWorkshop(), world);
  const unsubscribe = useWorldStore.subscribe((state) => game.sync(state.world));
  useTub.setState({ id: tub.id });
  stop = () => {
    unsubscribe();
    game.dispose();
  };
});
afterEach(() => stop());

/** Como la pantalla de juego: atiende lo que se echa y pone en uso lo que se despierta. */
const run = (seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    const { adding } = useSimulationStore.getState();
    if (adding) {
      useSimulationStore.setState({ adding: null });
      addTo(game, adding.id, adding.substance, adding.grams);
    }
    stirVessels(game.takeStirred());
    game.advance(1 / 60, STILL);
  }
};
const own = () => useWorldStore.getState().world.entities[tub.id]!;
function turn(label: string, to: number | string): void {
  const one = tunerOf(game, 'tub').settings.find((knob) => knob.label === label)!;
  if (one.kind === 'range') one.set(to as number);
  else if (one.kind === 'choice') one.set(to as string);
}
const press = (command: string) => tunerOf(game, 'tub').press(command);

describe('la cuba de reacción, a pie', () => {
  it('se llena, se le echa un metal, y se empieza de nuevo', () => {
    turn('Lleno al empezar', 60);
    run(0.1);
    const { reading } = game.mixtureOf(own())!;
    expect(reading.volume).toBeGreaterThan(20);
    turn('Sólido', 'Sodio');
    turn('Cantidad', 2);
    press('throw');
    run(20);
    // El agua con sodio se vuelve una base.
    expect(game.mixtureOf(own())!.reading.ph).toBeGreaterThan(9);
    press('renew');
    run(0.1);
    expect(game.mixtureOf(own())!.reading.ph).toBeCloseTo(reading.ph, 2);
  });

  it('tras romperse con una explosión, vuelve entera', () => {
    turn('Sólido', 'Cesio');
    turn('Cantidad', 500);
    press('throw');
    run(6);
    expect(game.isBroken(tub.id) || game.isGone(tub.id)).toBe(true);
    press('renew');
    run(0.2);
    expect(game.isBroken(tub.id) || game.isGone(tub.id)).toBe(false);
    expect(game.mixtureOf(own())!.reading.volume).toBeGreaterThan(1);
  });
});
