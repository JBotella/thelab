import type { Vec3 } from '@/core/math';
import { DECOR, type LevelBuilder } from './LevelBuilder';

/** Panel en una pared que mira al este, con lo que hay en otra planta. `at`: su centro, por arriba. */
export function buildDirectory(
  b: LevelBuilder,
  {
    title,
    sections,
    at: [x, top, z],
    tight = false,
  }: {
    readonly title: string;
    readonly sections: readonly string[];
    readonly at: Vec3;
    readonly tight?: boolean;
  },
): void {
  const [width, head, row] = tight ? [2.5, 0.27, 0.125] : [2.5, 0.4, 0.24];
  const height = head + sections.length * row + 0.08;
  b.box('lab-graphite', [x + 0.05, top - height / 2, z], [0.04, height, width], DECOR);
  const line = (text: string, y: number, tall: number) =>
    b.sign({
      text,
      position: [x + 0.08, y, z],
      rotation: [0, Math.PI / 2, 0],
      width: width - 0.1,
      height: tall,
    });
  line(title, top - head / 2 - 0.02, head - 0.06);
  sections.forEach((text, i) => line(text, top - head - (i + 0.5) * row, row - 0.03));
}
