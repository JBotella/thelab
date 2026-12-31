import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { Vec3 } from '@/core/math';
import { blocksOf, type Kerf } from '@/systems/thermal/kerf';

/** La malla de una pieza cortada: sus dos caras, y las paredes de cada corte. */
export function createCut(kerf: Kerf): BufferGeometry {
  const { axes, sides, columns, rows, cells } = kerf;
  const [w, h, thick] = sides;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const x = (column: number) => (column / columns - 0.5) * w;
  const y = (row: number) => (row / rows - 0.5) * h;
  // Con los ejes cambiados de orden, una vuelta a la izquierda puede ser a la derecha.
  const isEven = (axes[1] - axes[0] + 3) % 3 === 1;
  type Corner = readonly [number, number, number];
  const put = ([a, b, c]: Corner, normal: Corner, u: number, v: number) => {
    const at: [number, number, number] = [0, 0, 0];
    const out: [number, number, number] = [0, 0, 0];
    axes.forEach((axis, i) => {
      at[axis] = [a, b, c][i]!;
      out[axis] = normal[i]!;
    });
    positions.push(...(at satisfies Vec3));
    normals.push(...out);
    uvs.push(u, v);
  };
  /** Cuatro esquinas, vistas desde fuera hacia la izquierda, con los ejes en su orden. */
  const quad = (corners: readonly Corner[], normal: Corner, flat: boolean) => {
    const order = isEven ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const i of order) {
      const corner = corners[i]!;
      const [u, v] = flat ? [corner[0], corner[1]] : [corner[0] + corner[1], corner[2]];
      put(corner, normal, u + w / 2, v + h / 2);
    }
  };
  const top = thick / 2;
  for (const [column, row, endColumn, endRow] of blocksOf(kerf)) {
    const [x0, x1, y0, y1] = [x(column), x(endColumn), y(row), y(endRow)];
    const face = (z: number): Corner[] => [
      [x0, y0, z],
      [x1, y0, z],
      [x1, y1, z],
      [x0, y1, z],
    ];
    quad(face(top), [0, 0, 1], true);
    quad(face(-top).reverse(), [0, 0, -1], true);
  }
  const has = (column: number, row: number) =>
    column >= 0 &&
    row >= 0 &&
    column < columns &&
    row < rows &&
    cells[row * columns + column] === 1;
  // Paredes: las celdas seguidas de un mismo borde son una sola.
  const walls = (along: number, across: number, isRow: boolean) => {
    for (let line = 0; line < across; line++)
      for (const side of [-1, 1] as const) {
        const at = (i: number, shift: number) =>
          isRow ? has(i, line + shift) : has(line + shift, i);
        const isEdge = (i: number) => at(i, 0) && !at(i, side);
        for (let i = 0; i < along; i++) {
          if (!isEdge(i)) continue;
          const start = i;
          while (i < along && isEdge(i)) i++;
          const edge = side > 0 ? line + 1 : line;
          const [p, q]: Corner[] = isRow
            ? [
                [x(start), y(edge), 0],
                [x(i), y(edge), 0],
              ]
            : [
                [x(edge), y(start), 0],
                [x(edge), y(i), 0],
              ];
          const corners: Corner[] = [
            [p![0], p![1], -top],
            [q![0], q![1], -top],
            [q![0], q![1], top],
            [p![0], p![1], top],
          ];
          // En una fila, yendo hacia +X se ve desde −Y; en una columna, hacia +Y desde +X.
          if (isRow === side > 0) corners.reverse();
          quad(corners, isRow ? [0, side, 0] : [side, 0, 0], false);
        }
      }
  };
  walls(columns, rows, true);
  walls(rows, columns, false);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(Array.from({ length: positions.length / 3 }, (_, i) => i));
  return geometry;
}
