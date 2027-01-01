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
/** Hacia dónde mira, y hacia dónde queda la derecha de quien lo usa. */
const FACES = {
  east: { out: [1, 0], right: [0, -1], turn: Math.PI / 2 },
  west: { out: [-1, 0], right: [0, 1], turn: -Math.PI / 2 },
  north: { out: [0, -1], right: [-1, 0], turn: Math.PI },
  south: { out: [0, 1], right: [1, 0], turn: 0 },
} as const;

/** Pupitre con una fila de botones. `at`: su centro, en el suelo que pisa; mira hacia `faces`. */
export function buildConsole(
  b: LevelBuilder,
  [x, floor, z]: Vec3,
  faces: keyof typeof FACES,
  buttons: readonly ConsoleButton[],
): void {
  const { out, right, turn } = FACES[faces];
  const wide = buttons.length * WIDE;
  const spot = (aside: number, y: number, ahead: number): Vec3 => [
    x + right[0] * aside + out[0] * ahead,
    floor + y,
    z + right[1] * aside + out[1] * ahead,
  ];
  /** Ancho a lo largo del pupitre, alto y fondo. */
  const size = (long: number, high: number, deep: number): Vec3 =>
    out[0] === 0 ? [long, high, deep] : [deep, high, long];
  for (const side of [-1, 1])
    b.box('lab-graphite', spot(side * (wide / 2 - 0.2), 0.49, 0), size(0.12, 0.98, 0.12));
  b.box('lab-graphite', spot(0, 1.2, 0), size(wide, 0.44, 0.16));
  buttons.forEach(({ text, material = 'lab-safety', station }, i) => {
    const at = (i - (buttons.length - 1) / 2) * WIDE;
    b.box(material, spot(at, 1.12, 0.1), size(0.2, 0.14, 0.05), DECOR);
    b.sign({
      text,
      position: spot(at, 1.32, 0.086),
      rotation: [0, turn, 0],
      width: 0.42,
      height: 0.12,
    });
    const [one, other] = [spot(at - 0.25, 0.98, -0.1), spot(at + 0.25, 1.44, 0.15)];
    b.stations.push(
      station({
        min: one.map((n, k) => Math.min(n, other[k]!)) as unknown as Vec3,
        max: one.map((n, k) => Math.max(n, other[k]!)) as unknown as Vec3,
      }),
    );
  });
}
