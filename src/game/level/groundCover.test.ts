import { describe, expect, it } from 'vitest';
import { CATAPULT } from './catapult';
import { createGroundCover } from './groundCover';
import { ROAD } from './road';
import { createWorkshop } from './workshop';

describe('dónde crece la hierba', () => {
  const { pieces, trees } = createWorkshop();
  const isGrass = createGroundCover(pieces);

  it('ni en la nave, ni en la carretera, ni bajo la catapulta', () => {
    expect(isGrass(0, 0)).toBe(false);
    expect(isGrass(ROAD.x, ROAD.from + 300)).toBe(false);
    expect(isGrass(CATAPULT.x, CATAPULT.z)).toBe(false);
  });

  it('sí al lado de la carretera y donde caen los tiros', () => {
    expect(isGrass(ROAD.x + ROAD.width, ROAD.from + 303)).toBe(true);
    expect(isGrass(CATAPULT.x + 2, CATAPULT.z + 110)).toBe(true);
  });

  it('los árboles están en la hierba, y hay de varias clases', () => {
    expect(trees.length).toBeGreaterThan(150);
    expect(trees.filter(({ x, z }) => !isGrass(x, z))).toEqual([]);
    expect(new Set(trees.map(({ kind }) => kind)).size).toBe(3);
  });
});
