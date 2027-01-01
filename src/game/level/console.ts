import type { Bounds } from '@/core/geometry';
import type { Vec3 } from '@/core/math';
import type { MaterialId } from '@/materials/catalog';
import { DECOR, type LevelBuilder } from './LevelBuilder';
import type { Station } from './types';

export interface ConsoleButton {
  readonly text: string;
  readonly material?: MaterialId;
  readonly station: (bounds: Bounds) => Station;
}

/** m de cada botón. */
const WIDE = 0.5;

/** Pupitre con una fila de botones. `at`: su centro, en el suelo que pisa. `way`: 1, mira a +X; −1, a −X. */
export function buildConsole(
  b: LevelBuilder,
  [x, floor, z]: Vec3,
  way: 1 | -1,
  buttons: readonly ConsoleButton[],
): void {
  const wide = buttons.length * WIDE;
  for (const side of [-1, 1])
    b.box('lab-graphite', [x, floor + 0.49, z + side * (wide / 2 - 0.2)], [0.12, 0.98, 0.12]);
  b.box('lab-graphite', [x, floor + 1.2, z], [0.16, 0.44, wide]);
  buttons.forEach(({ text, material = 'lab-safety', station }, i) => {
    // De izquierda a derecha para quien lo mira.
    const at = z - way * (i - (buttons.length - 1) / 2) * WIDE;
    b.box(material, [x + way * 0.1, floor + 1.12, at], [0.05, 0.14, 0.2], DECOR);
    b.sign({
      text,
      position: [x + way * 0.086, floor + 1.32, at],
      rotation: [0, (way * Math.PI) / 2, 0],
      width: 0.42,
      height: 0.12,
    });
    const [near, far] = [x - way * 0.1, x + way * 0.15];
    b.stations.push(
      station({
        min: [Math.min(near, far), floor + 0.98, at - 0.25],
        max: [Math.max(near, far), floor + 1.44, at + 0.25],
      }),
    );
  });
}
