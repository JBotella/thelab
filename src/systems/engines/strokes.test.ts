import { expect, it } from 'vitest';
import { CYCLE, describeStroke, flameAt, pistonAt, strokeAt, valvesAt } from './strokes';

const size = { crank: 0.1, rod: 0.3 };
const at = (stroke: number, part = 0.5) => (stroke + part) * Math.PI;

it('el pistón baja, sube, baja y sube en cada ciclo', () => {
  const [top, bottom] = [size.rod + size.crank, size.rod - size.crank];
  [top, bottom, top, bottom, top].forEach((expected, i) =>
    expect(pistonAt(i * Math.PI, size)).toBeCloseTo(expected),
  );
});

it('cada válvula se abre solo en su tiempo, y las dos cierran al comprimir y al arder', () => {
  expect(valvesAt(at(0))).toEqual({ intake: 1, exhaust: 0 });
  expect(valvesAt(at(1))).toEqual({ intake: 0, exhaust: 0 });
  expect(valvesAt(at(2))).toEqual({ intake: 0, exhaust: 0 });
  expect(valvesAt(at(3)).exhaust).toBeCloseTo(1);
});

it('solo arde en el tercer tiempo, y cada dos vueltas se repite', () => {
  expect([0, 1, 2, 3].map((stroke) => flameAt(at(stroke)) > 0)).toEqual([
    false,
    false,
    true,
    false,
  ]);
  expect(flameAt(at(2, 0.1))).toBeGreaterThan(flameAt(at(2, 0.9)));
  expect(strokeAt(at(2) + CYCLE)).toBe(2);
  expect(strokeAt(at(3) - CYCLE)).toBe(3);
  expect(describeStroke(at(2), 4)).toMatch('3. Explosión');
  // A 300 rpm no da tiempo a leerlo.
  expect(describeStroke(at(2), 31)).toBeNull();
});
