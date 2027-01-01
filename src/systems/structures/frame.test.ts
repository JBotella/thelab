import { describe, expect, it } from 'vitest';
import { barsOf, BRIDGES, BRIDGE_MASS, BRIDGE_STUFFS, loadsOf, SPAN, weightOf } from './bridges';
import { solveFrame, strainOn } from './frame';

const [steel] = BRIDGE_STUFFS;
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

/** N que aguanta un puente antes de que ceda la primera barra. */
function holds(name: string, isSpread: boolean, stuff = steel!) {
  const design = BRIDGES.find((one) => one.name === name)!;
  const bars = barsOf(design, stuff);
  const { forces } = solveFrame(design.joints, bars, stuff, loadsOf(design.joints, isSpread))!;
  return (
    1 / Math.max(...bars.map((bar, i) => strainOn(design.joints, bar, forces[i]!, stuff).used))
  );
}

describe('estructuras de barras', () => {
  it('una viga apoyada baja P·L³/48EI en el centro y se dobla con P·L/4', () => {
    const design = BRIDGES[0]!;
    const bars = barsOf(design, steel!);
    const { moves, forces } = solveFrame(
      design.joints,
      bars,
      steel!,
      loadsOf(design.joints, false).map((n) => n * 1000),
    )!;
    const { inertia } = bars[0]!;
    expect(-moves[4]![1]).toBeCloseTo((1000 * SPAN ** 3) / (48 * steel!.young * inertia), 6);
    expect(Math.max(...forces.map(({ bending }) => bending))).toBeCloseTo((1000 * SPAN) / 4, 3);
  });

  it('en la celosía, el cordón de abajo tira y el de arriba empuja con M/h', () => {
    const design = BRIDGES[1]!;
    const bars = barsOf(design, steel!);
    const { forces } = solveFrame(design.joints, bars, steel!, loadsOf(design.joints, false))!;
    const middle = (name: string) =>
      bars.flatMap((bar, i) => (bar.name.includes(name) ? [forces[i]!.axial] : []));
    expect(Math.min(...middle('arriba'))).toBeCloseTo(-SPAN / 4 / 1.2, 1);
    expect(Math.max(...middle('abajo'))).toBeGreaterThan(0);
  });

  it('pesan lo mismo, y la celosía y el arco aguantan mucho más que la viga', () => {
    for (const design of BRIDGES)
      for (const stuff of BRIDGE_STUFFS)
        expect(sum(weightOf(design.joints, barsOf(design, stuff), stuff, 1))).toBeCloseTo(
          BRIDGE_MASS,
          6,
        );
    expect(holds('Celosía', false)).toBeGreaterThan(holds('Viga', false) * 3);
    expect(holds('Arco', true)).toBeGreaterThan(holds('Viga', true) * 3);
    // El arco, si la carga no está repartida, se dobla.
    expect(holds('Arco', true)).toBeGreaterThan(holds('Arco', false) * 2);
  });

  it('sin una barra de la que depende, no se sostiene', () => {
    const design = BRIDGES[0]!;
    const bars = barsOf(design, steel!).filter((_, i) => i !== 3);
    expect(solveFrame(design.joints, bars, steel!, loadsOf(design.joints, false))).toBeNull();
  });
});
