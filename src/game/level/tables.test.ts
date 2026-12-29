import { expect, it } from 'vitest';
import { onTable, TABLES, UPSTAIRS_TABLES, type TableSpot } from './experiments/tables';
import { createWorkshop } from './workshop';
import { WINDOW_WIDTH, WINDOWS } from './walls';
import { BASEMENT, BUILDING, HALF_D, SIDE_ROOMS } from './dimensions';

it('arriba las ventanas están a la misma distancia, y ni mesas ni carteles las tapan', () => {
  for (const { centers } of [WINDOWS.north, WINDOWS.east]) {
    const gaps = centers.slice(1).map((at, i) => at - centers[i]!);
    for (const gap of gaps) expect(gap).toBeCloseTo(gaps[0]!, 6);
  }
  const { signs } = createWorkshop();
  const names = UPSTAIRS_TABLES.map(({ title }) => signs.filter(({ text }) => text === title));
  // En su mesa y en el panel de la escalera.
  for (const found of names) expect(found).toHaveLength(2);
  for (const { x, length } of UPSTAIRS_TABLES) {
    for (const at of WINDOWS.north.centers) {
      expect(Math.abs(x - at)).toBeGreaterThan((length + WINDOW_WIDTH) / 2);
    }
  }
});

it('todas las mesas con experimentos están pegadas a una pared', () => {
  const walls = [
    BUILDING.north,
    -HALF_D,
    ...BASEMENT.z,
    ...SIDE_ROOMS.flatMap(({ x, z }) => [x[1], z[1]]),
  ];
  for (const table of Object.values<TableSpot>(TABLES)) {
    const [x, , z] = onTable(table, [0, 0, -0.85]);
    const back = Math.abs(Math.sin(table.yaw)) < 0.5 ? z : x;
    expect(
      walls.some((wall) => Math.abs(back - wall) < 0.03),
      table.title,
    ).toBe(true);
  }
});

it('entre dos mesas de una sala se pasa con holgura', () => {
  const { benches } = createWorkshop();
  // Cada una llega medio metro más allá de su tablero, y sin contar con eso ha de quedar 1 m.
  const near = (a: number, b: number, c: number, d: number) => Math.max(c - b, a - d) + 1;
  for (const table of Object.values<TableSpot>(TABLES).filter(({ floor }) => floor === 0)) {
    const own = benches.find(
      ({ min, max }) =>
        Math.abs((min[0] + max[0]) / 2 - table.x) < 0.01 &&
        Math.abs((min[2] + max[2]) / 2 - table.z) < 0.01,
    )!;
    const room = SIDE_ROOMS.find(
      ({ x, z }) => table.x > x[0] && table.x < x[1] && table.z > z[0] && table.z < z[1],
    );
    if (!room) continue;
    for (const other of benches) {
      const [x, , z] = other.min;
      if (other === own || other.min[1] > 2 || x < room.x[0] - 1 || x > room.x[1]) continue;
      if (z < room.z[0] - 1 || z > room.z[1]) continue;
      const gap = Math.max(
        near(own.min[0], own.max[0], other.min[0], other.max[0]),
        near(own.min[2], own.max[2], other.min[2], other.max[2]),
      );
      expect(gap, table.title).toBeGreaterThan(1);
    }
  }
});
