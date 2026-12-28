import { beforeEach, expect, it } from 'vitest';
import type { SprintReading } from '@/systems/vehicles/Sprint';
import { followJump, followSprint, forgetRecords, recordKey, useRecordStore } from './recordStore';

const CAR = recordKey('lab', 'coche');
const READY: SprintReading = {
  state: 'ready',
  time: 0,
  distance: -5,
  top: 0,
  standing: false,
  hundred: null,
  split: null,
  finish: null,
};
/** Una tanda como la ve el cronómetro, momento a momento. */
function race(time: number, top: number, { standing = true, finishes = true, car = CAR } = {}) {
  const start = { ...READY, state: 'running', standing } as const;
  const split = { time: time / 2, speed: top * 0.8 };
  followSprint(car, READY);
  followSprint(car, start);
  followSprint(car, { ...start, split, hundred: standing ? time / 5 : null, top });
  if (!finishes) return;
  const finish = { time, speed: top };
  followSprint(car, { ...start, state: 'done', split, finish, top, time });
}
const saved = (car = CAR) => useRecordStore.getState().cars[car];
beforeEach(() => useRecordStore.setState({ cars: {}, current: null, before: null }));

it('se queda con lo mejor de cada cosa, aunque sea de tandas distintas', () => {
  race(30, 50);
  race(25, 45);
  race(40, 60);
  expect(saved()).toEqual({ standing: { hundred: 5, split: 12.5, finish: 25, top: 60 } });
});

it('compara con las marcas de antes de la tanda, no con las que acaba de hacer', () => {
  race(30, 50);
  race(25, 55);
  expect(useRecordStore.getState().before!.finish).toBe(30);
  followSprint(CAR, READY);
  expect(useRecordStore.getState().before).toBeNull();
});

it('salir lanzado va aparte, y cada coche lleva las suyas', () => {
  race(30, 50);
  race(20, 60, { standing: false });
  race(15, 80, { car: recordKey('lab', 'otro') });
  expect(saved()!.standing!.finish).toBe(30);
  expect(saved()!.rolling).toEqual({ hundred: null, split: 10, finish: 20, top: 60 });
  expect(saved(recordKey('lab', 'otro'))!.standing!.finish).toBe(15);
  forgetRecords(CAR);
  expect(saved()).toBeUndefined();
  expect(saved(recordKey('lab', 'otro'))).toBeDefined();
});

it('sin llegar a la meta valen los 400 m, pero no la punta', () => {
  race(30, 50, { finishes: false });
  expect(saved()!.standing).toEqual({ hundred: 6, split: 15, finish: null, top: null });
});

it('guarda el salto más largo entero, si cae de pie y sin alas', () => {
  const jump = (distance: number, clean = true) =>
    ({
      state: 'done',
      left: -100,
      distance,
      time: distance / 30,
      height: 8,
      speed: 30,
      clean,
    }) as const;
  followJump(CAR, jump(50), false);
  followJump(CAR, jump(40), false);
  followJump(CAR, jump(90, false), false);
  followJump(CAR, jump(200), true);
  followJump(CAR, { ...jump(120), state: 'checking', clean: null }, false);
  expect(saved()!.jump).toEqual({ distance: 50, time: 50 / 30, height: 8, speed: 30 });
  // Correr después no lo borra.
  race(30, 50);
  expect(saved()!.jump!.distance).toBe(50);
});
