import { PerspectiveCamera } from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createStarterWorld } from '@/game/level/starterWorld';
import { createWorkshop } from '@/game/level/workshop';
import { GameRuntime } from '@/game/runtime/GameRuntime';
import { useSessionStore } from '@/state/sessionStore';
import { useSettingsStore } from '@/state/settingsStore';
import { gaitAt } from './figure/posture';
import { followWalker, isThirdPerson, leaveThirdPerson, sightOf } from './thirdPerson';

let game: GameRuntime;
beforeAll(async () => {
  game = await GameRuntime.create(createWorkshop(), {
    ...createStarterWorld(),
    entities: {},
    connections: {},
  });
});
afterAll(() => game.dispose());

describe('tercera persona', () => {
  it('va detrás, pero no atraviesa la pared', () => {
    const camera = new PerspectiveCamera();
    game.returnToStart([0, 0.05, 4]);
    followWalker(game, camera, { yaw: 0, pitch: 0 });
    expect(camera.position.z - game.eye[2]).toBeCloseTo(2.7, 1);
    // De espaldas a la pared sur, que está a menos de un metro.
    game.returnToStart([-6, 0.05, 7.2]);
    followWalker(game, camera, { yaw: 0, pitch: 0 });
    expect(camera.position.z).toBeLessThan(8);
    expect(camera.position.z).toBeGreaterThan(game.eye[2]);
  });

  it('las cosas se alcanzan desde la cabeza, no desde la cámara', () => {
    const camera = new PerspectiveCamera();
    game.returnToStart([0, 0.05, 4]);
    followWalker(game, camera, { yaw: 0, pitch: 0 });
    const { origin, direction } = sightOf(camera);
    expect(origin[2]).toBeCloseTo(game.eye[2], 2);
    expect(direction[2]).toBeCloseTo(-1);
    leaveThirdPerson();
    expect(sightOf(camera).origin).toEqual(camera.position.toArray());
  });

  it('con algo en la mano vuelve a primera persona', () => {
    useSettingsStore.setState({ thirdPerson: true });
    expect(isThirdPerson()).toBe(true);
    useSessionStore.setState({ held: 'Vaso' });
    expect(isThirdPerson()).toBe(false);
    useSessionStore.setState({ held: null });
    useSettingsStore.setState({ thirdPerson: false });
    expect(isThirdPerson()).toBe(false);
  });

  it('quieto se está de pie; despacio se anda, y a toda velocidad se corre con pasos más largos', () => {
    expect(gaitAt(0)).toMatchObject({ idle: 1, walk: 0, run: 0 });
    expect(gaitAt(2)).toMatchObject({ idle: 0, walk: 1, run: 0 });
    expect(gaitAt(7)).toMatchObject({ idle: 0, walk: 0, run: 1 });
    expect(gaitAt(7).stride).toBeGreaterThan(gaitAt(2).stride);
  });
});
