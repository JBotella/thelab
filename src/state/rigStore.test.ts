import { beforeEach, expect, it, vi } from 'vitest';
import { MODELS, opticsOf } from '@/systems/astronomy/optics';
import { fieldOf, POWERS } from '@/systems/astronomy/telescope';
import { changeRig, lookThroughMine, mount, stepEyepiece, useRig } from './rigStore';
import { fieldNow, nudgeTelescope, stepPower, useTelescope } from './telescopeStore';

vi.mock('./sessionStore', async (original) => ({
  ...(await original<typeof import('./sessionStore')>()),
  travelTo: vi.fn(),
}));

const { rig } = MODELS.find(({ name }) => name.includes('200/1200'))!;

beforeEach(() => {
  useRig.setState({ mine: false, rig });
  useTelescope.setState({ power: 0, offset: [0, 0], close: false });
});

it('no se monta nada imposible, ni lo guardado a medias', () => {
  expect(mount({ aperture: 99999, focal: -3, eyepiece: 7, barlow: NaN }, rig)).toEqual({
    ...rig,
    aperture: 500,
    focal: 200,
  });
  expect(mount({ tube: 'toString' as never, aperture: NaN }, rig)).toEqual(rig);
});

it('cada modo tiene su campo, y al volver al simple está como estaba', () => {
  expect(fieldNow()).toBe(fieldOf(POWERS[0]));
  lookThroughMine(true);
  expect(fieldNow()).toBe(opticsOf(rig).field);
  stepPower(1);
  expect(useRig.getState().rig.eyepiece).toBe(20);
  expect(useTelescope.getState().power).toBe(0);
  lookThroughMine(false);
  expect(fieldNow()).toBe(fieldOf(POWERS[0]));
});

it('los oculares tienen tope por los dos lados', () => {
  stepEyepiece(99);
  expect(useRig.getState().rig.eyepiece).toBe(4);
  stepEyepiece(-99);
  expect(useRig.getState().rig.eyepiece).toBe(40);
});

it('en un reflector, mover la vista a la derecha mueve el tubo al revés', () => {
  lookThroughMine(true);
  nudgeTelescope(0.0001, 0.0002);
  expect(useTelescope.getState().offset).toEqual([-0.0001, -0.0002]);
  useTelescope.setState({ offset: [0, 0] });
  changeRig({ tube: 'apo' });
  nudgeTelescope(0.0001, 0.0002);
  expect(useTelescope.getState().offset).toEqual([-0.0001, 0.0002]);
});
