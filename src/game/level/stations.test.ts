import { expect, it } from 'vitest';
import { add, scale, type Vec3 } from '@/core/math';
import { ORRERY_SPOT } from './astronomyRoom';
import { DOME_SCREEN } from './dome';
import { TELESCOPE } from './telescope';
import { stationAt } from './stations';
import { createWorkshop } from './workshop';

const { stations } = createWorkshop();
const centerOf = ({ bounds: { min, max } }: (typeof stations)[number]): Vec3 =>
  scale(add(min, max), 0.5);

const aimFrom = (eye: Vec3, target: Vec3) => {
  const away = add(target, scale(eye, -1));
  return stationAt(stations, eye, scale(away, 1 / Math.hypot(...away)));
};

it('cada botón de astronomía se elige mirándolo, de cerca, de lado y desde el otro lado de la mesa', () => {
  const buttons = stations.filter(({ kind }) => kind === 'orrery');
  expect(buttons).toHaveLength(7);
  const { x, z, floor, radius } = ORRERY_SPOT;
  const eyes = [
    [x + radius + 0.5, z],
    [x + radius + 0.9, z + 1.4],
    [x + 0.5, z - radius - 0.6],
    [x - radius - 0.6, z],
    [x - radius - 0.6, z + 1.2],
  ].map(([ex, ez]): Vec3 => [ex!, floor + 1.66, ez!]);
  for (const eye of eyes) {
    for (const button of buttons) expect(aimFrom(eye, centerOf(button))).toBe(button);
  }
});

it('ningún mando sale de su pared más de lo que se ve', () => {
  for (const { kind, bounds } of stations) {
    if (!['orrery', 'light', 'weather', 'planetarium'].includes(kind)) continue;
    const thin = Math.min(bounds.max[0] - bounds.min[0], bounds.max[2] - bounds.min[2]);
    expect(thin).toBeLessThan(0.35);
  }
});

it('en la mesa de la cúpula se elige cada botón, y la pantalla entera', () => {
  const console = stations.filter(({ kind }) => kind === 'planetarium');
  expect(console.map((one) => 'command' in one && one.command).sort()).toEqual([
    'figures',
    'now',
    'pace',
    'panel',
  ]);
  const [x, , z] = DOME_SCREEN.position;
  for (const eye of [
    [x + 1.2, 1.7, z],
    [x + 1.5, 1.7, z + 1],
  ] as Vec3[]) {
    for (const one of console) expect(aimFrom(eye, centerOf(one))).toBe(one);
  }
});

it('el telescopio se usa desde cualquier lado', () => {
  const telescope = stations.find(({ kind }) => kind === 'telescope')!;
  const { x, z, floor, pivot } = TELESCOPE;
  for (const [dx, dz] of [
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
  ] as const) {
    expect(aimFrom([x + dx, floor + 1.7, z + dz], [x, floor + pivot, z])).toBe(telescope);
  }
});
