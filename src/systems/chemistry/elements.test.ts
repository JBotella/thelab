import { describe, expect, it } from 'vitest';
import { electronCount, elementOf, ELEMENTS, neutronsOf } from './elements';
import { cellOf, elementAt, rectOf } from './periodicLayout';

const bySymbol = (symbol: string) => ELEMENTS.find((element) => element.symbol === symbol)!;

describe('tabla periódica', () => {
  it('tiene los 118, en orden y sin repetir símbolos', () => {
    expect(ELEMENTS).toHaveLength(118);
    ELEMENTS.forEach((element, i) => expect(element.number).toBe(i + 1));
    expect(new Set(ELEMENTS.map(({ symbol }) => symbol)).size).toBe(118);
    expect(ELEMENTS.every(({ mass }) => mass > 0)).toBe(true);
  });

  it('cada uno en su sitio', () => {
    expect(bySymbol('H')).toMatchObject({ period: 1, group: 1, block: 's' });
    expect(bySymbol('He')).toMatchObject({ period: 1, group: 18 });
    expect(bySymbol('Fe')).toMatchObject({ period: 4, group: 8, block: 'd' });
    expect(bySymbol('Hf')).toMatchObject({ period: 6, group: 4 });
    expect(bySymbol('Hg')).toMatchObject({ period: 6, group: 12 });
    expect(bySymbol('Pb')).toMatchObject({ period: 6, group: 14, block: 'p' });
    expect(bySymbol('Ce')).toMatchObject({ period: 6, group: null, block: 'f' });
    expect(bySymbol('Rf')).toMatchObject({ period: 7, group: 4 });
    expect(bySymbol('Og')).toMatchObject({ period: 7, group: 18 });
    // En cada casilla del cuerpo principal, uno solo.
    const cells = ELEMENTS.filter(({ group }) => group !== null).map(
      ({ period, group }) => `${period}-${group}`,
    );
    expect(new Set(cells).size).toBe(cells.length);
    expect(cells).toHaveLength(118 - 30);
  });

  it('la configuración electrónica reparte todos sus electrones', () => {
    for (const element of ELEMENTS) {
      expect(electronCount(element.configuration), element.symbol).toBe(element.number);
    }
    expect(bySymbol('Fe').configuration).toBe('[Ar] 3d⁶ 4s²');
    expect(bySymbol('Cu').configuration).toBe('[Ar] 3d¹⁰ 4s¹');
    expect(bySymbol('Na').configuration).toBe('[Ne] 3s¹');
    expect(bySymbol('Pb').configuration).toBe('[Xe] 4f¹⁴ 5d¹⁰ 6s² 6p²');
  });

  it('estado, radiactividad y neutrones', () => {
    expect(bySymbol('Hg').state).toBe('liquid');
    expect(bySymbol('Br').state).toBe('liquid');
    expect(bySymbol('Cl').state).toBe('gas');
    expect(bySymbol('Fe').state).toBe('solid');
    expect(bySymbol('Pb').radioactive).toBe(false);
    expect(bySymbol('U')).toMatchObject({ radioactive: true, synthetic: false });
    expect(bySymbol('Tc')).toMatchObject({ radioactive: true, synthetic: true });
    expect(neutronsOf(elementOf(6)!)).toBe(6);
    expect(neutronsOf(bySymbol('U'))).toBe(146);
  });
});

describe('disposición de la tabla', () => {
  it('cada casilla devuelve su elemento', () => {
    for (const element of ELEMENTS) {
      const { x, y, w, h } = rectOf(cellOf(element));
      expect(elementAt(x + w / 2, y + h / 2), element.symbol).toBe(element.number);
    }
  });

  it('fuera de las casillas no hay nada', () => {
    // Encima del grupo 2, en el primer periodo, y en el hueco antes de los lantánidos.
    const { x, y, w, h } = rectOf({ column: 5, row: 0 });
    expect(elementAt(x + w / 2, y + h / 2)).toBeNull();
    expect(elementAt(0.001, 0.001)).toBeNull();
  });
});

describe('propiedades físicas', () => {
  it('densidad, fusión, ebullición y descubrimiento, coherentes con el estado', () => {
    for (const element of ELEMENTS) {
      const { symbol, density, melting, boiling, state } = element;
      if (density !== null) expect(density, symbol).toBeGreaterThan(0);
      if (melting !== null && boiling !== null) expect(melting, symbol).toBeLessThan(boiling);
      // A 20 °C: un gas ya hierve, un líquido no, un sólido ni se funde.
      if (state === 'gas' && boiling !== null) expect(boiling, symbol).toBeLessThan(20);
      if (state === 'liquid') expect([melting! < 20, boiling! > 20], symbol).toEqual([true, true]);
      if (state === 'solid' && melting !== null) expect(melting, symbol).toBeGreaterThan(20);
      if (state === 'gas' && density !== null) expect(density, symbol).toBeLessThan(0.01);
      if (element.discovered !== null) expect(element.discovered, symbol).toBeLessThanOrEqual(2010);
    }
    expect(bySymbol('Fe')).toMatchObject({ density: 7.874, melting: 1538, discovered: null });
    expect(bySymbol('Hg').melting).toBe(-38.83);
    expect(bySymbol('C')).toMatchObject({ sublimes: true, melting: null, boiling: 3642 });
    expect(bySymbol('Os').density).toBeGreaterThan(bySymbol('Pb').density!);
    expect(bySymbol('Og')).toMatchObject({ density: null, melting: null, discovered: 2002 });
  });
});
