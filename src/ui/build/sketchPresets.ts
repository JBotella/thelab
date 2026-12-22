import type { Corner, Point2 } from '@/core/outline';
import type { Sketch, SketchKind } from '@/entities/sketch';

const corners = (...points: Point2[]): Corner[] => points.map((at) => ({ at }));
const circle = (sides: number, radius: number) =>
  corners(
    ...Array.from({ length: sides }, (_, i): Point2 => {
      // Con un lado abajo, para que apoye.
      const angle = Math.PI / 2 + ((i + 0.5) / sides) * 2 * Math.PI;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius];
    }),
  );
/** Dos medios círculos. */
const disc = (radius: number): Corner[] => [
  { at: [-radius, 0], bulge: 0.5 },
  { at: [radius, 0], bulge: 0.5 },
];

/** Dibujos para empezar, en cuadros de la hoja. */
export const PRESETS: Readonly<Record<SketchKind, readonly (Sketch & { name: string })[]>> = {
  profile: [
    { name: 'Rectángulo', corners: corners([-8, -4], [8, -4], [8, 4], [-8, 4]), holes: [] },
    { name: 'Triángulo', corners: corners([-8, 6], [0, -6], [8, 6]), holes: [] },
    {
      name: 'L',
      corners: corners([-7, -7], [-3, -7], [-3, 3], [7, 3], [7, 7], [-7, 7]),
      holes: [],
    },
    {
      name: 'U',
      corners: corners(
        ...([
          [-8, -7],
          [-4, -7],
          [-4, 3],
          [4, 3],
          [4, -7],
          [8, -7],
          [8, 7],
          [-8, 7],
        ] as Point2[]),
      ),
      holes: [],
    },
    { name: 'Hexágono', corners: circle(6, 8), holes: [] },
    { name: 'Disco', corners: disc(8), holes: [] },
    {
      name: 'Leva',
      corners: [
        { at: [-4, 0], bulge: 0.5 },
        { at: [4, 0] },
        { at: [2, 8], bulge: 0.5 },
        { at: [-2, 8] },
      ],
      holes: [{ center: [0, 0], radius: 1 }],
      hub: true,
    },
    {
      name: 'Biela',
      corners: [
        { at: [-10, 2], bulge: 0.5 },
        { at: [-10, -2] },
        { at: [10, -2], bulge: 0.5 },
        { at: [10, 2] },
      ],
      holes: [
        { center: [-10, 0], radius: 1 },
        { center: [10, 0], radius: 1 },
      ],
      hub: true,
    },
  ],
  turned: [
    {
      name: 'Rueda',
      corners: corners([0, -2], [8, -2], [8, 2], [0, 2]).map((corner, i) =>
        i === 1 || i === 2 ? { ...corner, round: 1 } : corner,
      ),
      holes: [],
    },
    {
      name: 'Polea',
      corners: corners([0, -2], [8, -2], [6, 0], [8, 2], [0, 2]),
      holes: [],
    },
    {
      name: 'Neumático',
      corners: [{ at: [6, -2] }, { at: [9, -2], bulge: 0.2 }, { at: [9, 2] }, { at: [6, 2] }],
      holes: [],
    },
    {
      name: 'Copa',
      corners: [
        { at: [0, 8] },
        { at: [5, 8] },
        { at: [5, 7] },
        { at: [1, 6], round: 1 },
        { at: [1, 1], round: 1 },
        { at: [6, -3], round: 3 },
        { at: [6, -8] },
        { at: [5, -8] },
        { at: [5, -3], round: 3 },
        { at: [0, 0] },
      ],
      holes: [],
    },
    { name: 'Cono', corners: corners([0, -7], [6, 7], [0, 7]), holes: [] },
    {
      name: 'Peonza',
      corners: [
        { at: [0, -7] },
        { at: [1, -7], round: 0.5 },
        { at: [1, -3], round: 1 },
        { at: [7, -2], round: 1.5 },
        { at: [5, 2], round: 3 },
        { at: [0, 8] },
      ],
      holes: [],
    },
  ],
};

export function presetAt({ corners, holes, hub }: Sketch, step: number): Sketch {
  const scaled = ([x, z]: Point2): Point2 => [x * step, z * step];
  return {
    corners: corners.map(({ at, round, bulge }) => ({
      at: scaled(at),
      ...(round ? { round: round * step } : {}),
      ...(bulge ? { bulge } : {}),
    })),
    holes: holes.map(({ center, radius }) => ({ center: scaled(center), radius: radius * step })),
    ...(hub ? { hub } : {}),
  };
}
