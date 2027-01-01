import type { Bar, Joint, Stuff } from './frame';

/** m de un apoyo a otro, y tramos del tablero. */
export const SPAN = 9;
export const PANELS = 8;
/** kg de material: los mismos en los tres puentes, si no se cambian. */
export const BRIDGE_MASS = 250;

export interface BridgeStuff extends Stuff {
  readonly name: string;
  readonly density: number;
  readonly color: string;
}
/** Lo que aguantan al tirar de ellos o doblarlos, en construcción. */
export const BRIDGE_STUFFS: readonly BridgeStuff[] = [
  { name: 'acero', density: 7850, young: 200e9, yields: 250e6, color: '#9aa6ad' },
  { name: 'aluminio estructural', density: 2700, young: 70e9, yields: 240e6, color: '#ccd4d8' },
  { name: 'madera', density: 500, young: 11e9, yields: 24e6, color: '#c99a66' },
  { name: 'bambú', density: 700, young: 17e9, yields: 60e6, color: '#d9c06f' },
  {
    ...{ name: 'acero de alta resistencia', density: 7850, young: 200e9 },
    ...{ yields: 690e6, color: '#7f8f9a' },
  },
  { name: 'titanio', density: 4430, young: 114e9, yields: 880e6, color: '#b5b1aa' },
  // Con las fibras en todas direcciones, que es como se usa.
  { name: 'fibra de carbono', density: 1600, young: 70e9, yields: 500e6, color: '#3a4046' },
];

type Shape = readonly [a: number, b: number, name: string, group: number];
/**
 * Cada grupo de barras se lleva una parte del material. `spread`: m de radio de giro de su perfil si
 * fuera de acero, que dice lo separado que está el metal de su centro.
 */
interface Design {
  readonly name: string;
  readonly joints: readonly Joint[];
  readonly bars: readonly Shape[];
  readonly groups: readonly { readonly share: number; readonly spread: number }[];
}

const step = SPAN / PANELS;
const deck = (both: boolean): Joint[] =>
  Array.from({ length: PANELS + 1 }, (_, i) => ({
    x: i * step - SPAN / 2,
    y: 0,
    ...(i === 0 && { fixed: [true, true] as const }),
    // El otro apoyo deja que se alargue, salvo si tiene que aguantar el empuje de un arco.
    ...(i === PANELS && { fixed: [both, true] as const }),
  }));
const floor = (name: string, group = 0): Shape[] =>
  Array.from({ length: PANELS }, (_, i) => [i, i + 1, name, group]);

function beam(): Design {
  const groups = [{ share: 1, spread: 0.083 }];
  return { name: 'Viga', joints: deck(false), bars: floor('La viga'), groups };
}

function truss(): Design {
  const high = 1.2;
  const top = (i: number) => PANELS + i;
  const joints = [
    ...deck(false),
    ...Array.from({ length: PANELS - 1 }, (_, i) => ({
      x: (i + 1) * step - SPAN / 2,
      y: high,
    })),
  ];
  const bars: Shape[] = floor('Un tramo del cordón de abajo');
  for (let i = 1; i < PANELS - 1; i++)
    bars.push([top(i), top(i + 1), 'Un tramo del cordón de arriba', 1]);
  bars.push([0, top(1), 'La diagonal del extremo', 1]);
  bars.push([PANELS, top(PANELS - 1), 'La diagonal del extremo', 1]);
  for (let i = 1; i < PANELS; i++) bars.push([i, top(i), 'Un montante', 2]);
  // Las diagonales bajan hacia el centro: así trabajan tirando de ellas.
  for (let i = 1; i < PANELS / 2; i++) {
    bars.push([top(i), i + 1, 'Una diagonal', 2]);
    bars.push([top(PANELS - i), PANELS - i - 1, 'Una diagonal', 2]);
  }
  const groups = [
    { share: 0.35, spread: 0.022 },
    { share: 0.4, spread: 0.026 },
    { share: 0.25, spread: 0.018 },
  ];
  return { name: 'Celosía', joints, bars, groups };
}

function arch(): Design {
  const rise = 2;
  const top = (i: number) => PANELS + i;
  const joints = [
    ...deck(true),
    ...Array.from({ length: PANELS - 1 }, (_, i) => {
      const u = ((i + 1) / PANELS) * 2 - 1;
      return { x: (u * SPAN) / 2, y: rise * (1 - u * u) };
    }),
  ];
  const bars: Shape[] = floor('El tablero');
  bars.push(
    [0, top(1), 'El arranque del arco', 1],
    [top(PANELS - 1), PANELS, 'El arranque del arco', 1],
  );
  for (let i = 1; i < PANELS - 1; i++) bars.push([top(i), top(i + 1), 'El arco', 1]);
  for (let i = 1; i < PANELS; i++) bars.push([top(i), i, 'Un tirante', 2]);
  const groups = [
    { share: 0.25, spread: 0.03 },
    { share: 0.67, spread: 0.06 },
    { share: 0.08, spread: 0.01 },
  ];
  return { name: 'Arco', joints, bars, groups };
}

export const BRIDGES: readonly Design[] = [beam(), truss(), arch()];

/** Las barras de un puente de ese material, con la sección que les toca para pesar lo que pesa. */
export function barsOf(
  { joints, bars, groups }: Design,
  { density }: BridgeStuff,
  mass = BRIDGE_MASS,
): Bar[] {
  const long = ([a, b]: Shape) =>
    Math.hypot(joints[b]!.x - joints[a]!.x, joints[b]!.y - joints[a]!.y);
  return bars.map((bar) => {
    const { share, spread } = groups[bar[3]]!;
    const whole = bars
      .filter(([, , , group]) => group === bar[3])
      .reduce((n, one) => n + long(one), 0);
    const area = (mass * share) / (density * whole);
    // Con un material más ligero el perfil es más grande, no más macizo.
    const wide = spread * Math.sqrt(7850 / density);
    return {
      a: bar[0],
      b: bar[1],
      name: bar[2],
      area,
      inertia: area * wide ** 2,
      edge: wide * 1.3,
    };
  });
}

/** N en cada nudo del tablero por cada N de carga: en el centro o repartida. */
export const loadsOf = (joints: readonly Joint[], isSpread: boolean): number[] =>
  joints.map((_, i) =>
    isSpread ? (i > 0 && i < PANELS ? 1 / (PANELS - 1) : 0) : i === PANELS / 2 ? 1 : 0,
  );
/** N de su propio peso en cada nudo. */
export const weightOf = (
  joints: readonly Joint[],
  bars: readonly Bar[],
  { density }: BridgeStuff,
  gravity: number,
): number[] => {
  const loads = joints.map(() => 0);
  for (const { a, b, area } of bars) {
    const long = Math.hypot(joints[b]!.x - joints[a]!.x, joints[b]!.y - joints[a]!.y);
    for (const end of [a, b]) loads[end]! += (area * long * density * gravity) / 2;
  }
  return loads;
};
