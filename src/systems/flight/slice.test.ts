import { describe, expect, it } from 'vitest';
import { AirSlice, INFLOW } from './slice';

const [COLUMNS, ROWS] = [120, 48];
function around(isIn: (x: number, y: number) => boolean): AirSlice {
  const air = new AirSlice(COLUMNS, ROWS);
  const solid = new Uint8Array(COLUMNS * ROWS);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLUMNS; x++) if (isIn(x, y)) solid[y * COLUMNS + x] = 1;
  air.fill(solid);
  return air;
}
const speedAt = (air: AirSlice, x: number, y: number) => air.u[y * COLUMNS + x]! / INFLOW;

describe('corte del aire', () => {
  it('sin nada en medio, pasa de largo', () => {
    const air = around(() => false);
    for (let i = 0; i < 600; i++) air.step();
    for (const x of [20, 60, 110]) expect(speedAt(air, x, 24)).toBeCloseTo(1, 1);
  });

  it('corre más por los lados de un bloque, y detrás deja un hueco con remolinos', () => {
    const air = around((x, y) => x >= 30 && x < 42 && y >= 18 && y < 30);
    const seen: number[] = [];
    for (let i = 0; i < 4000; i++) {
      air.step();
      if (i > 2500 && i % 20 === 0) seen.push(air.v[24 * COLUMNS + 60]!);
    }
    expect(speedAt(air, 36, 34)).toBeGreaterThan(1.1);
    expect(speedAt(air, 45, 24)).toBeLessThan(0.5);
    // Detrás, sube y baja.
    expect(Math.max(...seen)).toBeGreaterThan(INFLOW * 0.1);
    expect(Math.min(...seen)).toBeLessThan(-INFLOW * 0.1);
    expect(air.u.every(Number.isFinite)).toBe(true);
  }, 30000);

  it('una plancha de canto apenas lo estorba', () => {
    const wakeOf = (air: AirSlice) => {
      for (let i = 0; i < 2000; i++) air.step();
      let lost = 0;
      for (let y = 4; y < ROWS - 4; y++) lost += Math.max(0, 1 - speedAt(air, 80, y));
      return lost;
    };
    const edge = wakeOf(around((x, y) => x >= 30 && x < 46 && y >= 23 && y < 25));
    const flat = wakeOf(around((x, y) => x >= 30 && x < 32 && y >= 16 && y < 32));
    expect(flat).toBeGreaterThan(edge * 2.5);
  }, 30000);
});
