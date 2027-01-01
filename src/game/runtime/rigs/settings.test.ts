import { describe, expect, it } from 'vitest';
import { PhysicsWorld } from '@/engine/physics/PhysicsWorld';
import type { RigId } from '@/game/level/types';
import { createRigs } from './index';
import type { Rig } from './Rig';

const fresh = async () => {
  const physics = await PhysicsWorld.create([0, -9.81, 0]);
  return { physics, rigs: createRigs(physics) };
};
const knob = (rig: Rig, label: string) => {
  const found = rig.settings().find((one) => one.label === label);
  if (!found || found.kind === 'action') throw new Error(`No hay ajuste «${label}»`);
  return found;
};
const turn = (rig: Rig, label: string, to: number | string) => {
  const one = knob(rig, label);
  if (one.kind === 'range') one.set(to as number);
  else one.set(to as string);
};
const IDS = Object.keys((await fresh()).rigs) as RigId[];

describe('ajustes libres', () => {
  for (const id of IDS)
    it(`${id}: cada mando se queda donde se pone, y en los extremos la máquina funciona`, async () => {
      const { physics, rigs } = await fresh();
      const rig: Rig = rigs[id];
      const first = rig.settings().find(({ kind }) => kind === 'action');
      for (const label of rig.settings().map((one) => one.label)) {
        const one = rig.settings().find((other) => other.label === label);
        if (!one || one.kind === 'action') continue;
        for (const to of one.kind === 'range' ? [one.min, one.max] : one.options) {
          turn(rig, label, to);
          expect(knob(rig, label).value).toBe(to);
          if (first?.kind === 'action') rig.act(first.command);
          for (let i = 0; i < 20; i++) {
            if (id === 'wrecker') physics.step(1 / 60);
            rig.step(1 / 60);
          }
          expect(JSON.stringify(rig.read())).not.toMatch(/NaN|∞|null|undefined/);
          // Con la máquina en marcha, hay cosas que no se pueden cambiar.
          rig.reset?.();
        }
        // De vuelta a como estaba, para no probar solo lo más raro.
        turn(rig, label, one.value);
      }
    });

  it('un dique más alto que el agua salva la casa que uno bajo no salva', async () => {
    const moved = async (rise: number) => {
      const { flume } = (await fresh()).rigs;
      turn(flume, 'Agua en la presa', 0.9);
      turn(flume, 'Dique', 'Sí');
      turn(flume, 'Altura del dique', rise);
      flume.act('start');
      for (let i = 0; i < 16 * 60; i++) flume.step(1 / 60);
      return Math.abs(flume.spot.at - flume.thing!.at);
    };
    expect(await moved(0.05)).toBeGreaterThan(0.12);
    expect(await moved(0.7)).toBeLessThan(0.05);
  });

  it('un barco más pesado que el agua que desaloja se hunde', async () => {
    const { flume } = (await fresh()).rigs;
    turn(flume, 'Qué ola', 'Oleaje');
    turn(flume, 'En el agua', 'Barco');
    const floating = flume.spot.y;
    turn(flume, 'Cuánto pesa', 80);
    expect(floating).toBeGreaterThan(0.2);
    expect(flume.spot.y).toBe(0);
  });

  it('un muro con la mitad de grueso o de agarre cuesta la mitad de tirar', async () => {
    const { wrecker } = (await fresh()).rigs;
    const { tough, thick } = wrecker.wall;
    turn(wrecker, 'Grosor del muro', thick / 2);
    expect(wrecker.wall.tough).toBeCloseTo(tough / 2, 6);
    turn(wrecker, 'Agarre entre los bloques', 0.5);
    expect(wrecker.wall.tough).toBeCloseTo(tough / 4, 6);
  });

  it('la pastilla solo flota si se enfría lo bastante para su material', async () => {
    const floats = async (ceramic: string, coolant: string) => {
      const { maglev } = (await fresh()).rigs;
      turn(maglev, 'Pastilla de', ceramic);
      turn(maglev, 'Enfriar con', coolant);
      maglev.act('cool');
      maglev.step(1 / 60);
      return maglev.state === 'floating';
    };
    expect(await floats('YBCO', 'Nitrógeno líquido')).toBe(true);
    expect(await floats('YBCO', 'Hielo seco')).toBe(false);
    expect(await floats('Niobio', 'Hidrógeno líquido')).toBe(false);
    expect(await floats('Niobio', 'Helio líquido')).toBe(true);
  });

  it('con el doble de material, un puente aguanta al menos el doble', async () => {
    const holds = async (mass: number) => {
      const { bridge } = (await fresh()).rigs;
      turn(bridge, 'Cuánto material', mass);
      bridge.act('load');
      for (let i = 0; i < 150 * 60 && !bridge.broken; i++) bridge.step(1 / 60);
      return bridge.broken!.load;
    };
    expect((await holds(500)) / (await holds(250))).toBeGreaterThan(1.9);
  });
});
