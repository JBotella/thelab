import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHistory } from '@/editor/history';
import { createEntity } from '@/entities/registry';
import { PRESS } from '@/game/level/press';
import type { WorldDocument } from '@/entities/types';
import { createStarterWorld } from '@/game/level/starterWorld';
import type { TunerId } from '@/game/level/types';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from '@/game/runtime/GameRuntime';
import { yieldForce } from '@/systems/materials/crushing';
import { useCannons } from './cannons';
import { pressMine, takeMine } from './press';
import { tunerOf } from './rigs';
import { useWorldStore } from './worldStore';

const STILL = { forward: 0, strafe: 0, sprint: false, jump: false, yaw: 0 };
let game: GameRuntime;
let stop = () => {};
beforeEach(async () => {
  const world: WorldDocument = {
    ...createStarterWorld(),
    ...{ entities: {}, connections: {}, controls: {}, programs: {}, running: [] },
  };
  useWorldStore.setState(createHistory(world));
  useCannons.setState({ targets: 0, custom: null });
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
const knob = (id: TunerId, label: string) =>
  tunerOf(game, id).settings.find((one) => one.label === label)!;
function turn(id: TunerId, label: string, to: number | string): void {
  const one = knob(id, label);
  if (one.kind === 'range') one.set(to as number);
  else if (one.kind === 'choice') one.set(to as string);
}
const press = (id: TunerId, command: string) => tunerOf(game, id).press(command);

describe('los ajustes de la prensa, la bobina y los cañones', () => {
  it.each(['press', 'tesla', 'cannons', 'tunnel'] as const)(
    '%s: cada mando, hasta sus extremos',
    (id) => {
      if (id === 'press') turn(id, 'Pieza', 'A medida');
      const { title, settings } = tunerOf(game, id);
      expect(title).not.toBe('');
      for (const one of settings) {
        if (one.kind !== 'range') continue;
        for (const [to, kept] of [
          [one.min - 1, one.min],
          [one.max + 1, one.max],
        ] as const) {
          one.set(to);
          const now = knob(id, one.label);
          expect(now.kind === 'range' && now.value).toBeCloseTo(kept, 6);
          run(0.1);
        }
      }
    },
  );

  it('una pieza a medida cede con lo que aguanta su material por su área', () => {
    turn('press', 'Pieza', 'A medida');
    turn('press', 'De', 'Plomo');
    turn('press', 'Ancho', 0.1);
    turn('press', 'Alto', 0.2);
    const { specimen } = game.crusher;
    expect(specimen.name).toBe('Cilindro de plomo');
    expect(yieldForce(specimen)! / (8e6 * Math.PI * 0.05 ** 2)).toBeCloseTo(1, 1);
    press('press', 'press');
    run(7);
    expect(game.crusher.record.yielded).not.toBeNull();
    // No es de nadie: no hay nada que devolver.
    takeMine(game);
    expect(game.crusher.own).not.toBeNull();
    turn('press', 'Pieza', 'Sandía');
    expect(game.crusher.own).toBeNull();
  });

  it('al marcar LA MÍA se quita la de muestra, y la prensa no baja hasta que haya otra', () => {
    const { crusher } = game;
    pressMine(game);
    expect(crusher.isEmpty).toBe(true);
    press('press', 'press');
    run(0.5);
    expect(crusher.phase).toBe('idle');
    const mine = createEntity('primitive.box', {
      params: { width: 0.2, height: 0.2, depth: 0.2 },
      transform: { position: [PRESS.x, PRESS.bed + 0.1, PRESS.z] },
    });
    useWorldStore.setState(({ world }) => ({
      world: { ...world, entities: { [mine.id]: mine } },
    }));
    press('press', 'press');
    expect(crusher.isMine).toBe(true);
    expect(crusher.phase).toBe('down');
    takeMine(game);
    expect(crusher.isEmpty).toBe(true);
    turn('press', 'Pieza', 'A medida');
    expect(crusher.isEmpty).toBe(false);
  });

  it('se para con las toneladas que se le diga', () => {
    turn('press', 'Aprieta hasta', 50);
    press('press', 'press');
    run(12);
    expect(game.crusher.record.yielded).toBeNull();
    expect(game.crusher.record.most).toBeCloseTo(50 * 9810, 0);
  });

  it('con menos peso, el proyectil sale más deprisa; y da en las dianas elegidas', () => {
    turn('cannons', 'Energía para cada uno', 200);
    turn('cannons', 'Primera diana', 'Gel balístico');
    turn('cannons', 'Grosor de la primera', 300);
    const shoot = (grams: number) => {
      turn('cannons', 'Peso del proyectil', grams);
      press('cannons', 'fire');
      expect(tunerOf(game, 'cannons').settings).toHaveLength(0);
      for (let i = 0; i < 40 && game.cannons.isBusy; i++) run(0.5);
      return game.cannons.barrels.rail.result!;
    };
    const [light, heavy] = [shoot(20), shoot(120)];
    expect(light.speed).toBeGreaterThan(heavy.speed * 1.5);
    expect(heavy.end).toMatch(/Gel balístico de 30 cm/);
  });

  it('la varilla y la potencia de la bobina van a donde se pongan', () => {
    turn('tesla', 'Potencia', 10);
    turn('tesla', 'Varilla de tierra', 0.5);
    press('tesla', 'power');
    run(2);
    expect(game.tesla.gap).toBe(0.5);
    expect(game.tesla.arcs.some(({ hit }) => hit === 'rod')).toBe(true);
    turn('tesla', 'Red eléctrica', '60 Hz, como en América');
    run(0.1);
    expect(game.tesla.pitch).toBe(120);
  });
});
