import type { Vec3 } from '@/core/math';
import { TOP } from '../benches';
import { DECOR, type LevelBuilder } from '../LevelBuilder';
import { themedTables, type ThemedTable } from '.';

const COLUMNS = 4;
const BUTTON = { height: 0.15, gap: 0.05, wide: 0.92 } as const;
/** m del tablero al borde de abajo del cartel: deja ver lo que hay detrás. */
const LIFT = 0.4;
/** Se eligen también desde el otro lado de la mesa. */
const ACROSS = 6;
const HALF_DEPTH = 0.85;

/** Cartel de una mesa: su nombre y un botón por experimento, al fondo del tablero. */
function buildBoard(b: LevelBuilder, table: ThemedTable): void {
  const { x, z, floor, title, id, experiments } = table;
  const rows = Math.ceil((experiments.length + 1) / COLUMNS);
  const step = BUTTON.wide + BUTTON.gap;
  const width = COLUMNS * step + BUTTON.gap;
  const height = 0.24 + rows * (BUTTON.height + BUTTON.gap);
  const back = z - HALF_DEPTH + 0.04;
  const low = floor + TOP + LIFT;
  b.box('lab-graphite', [x, low + height / 2, back], [width, height, 0.03], DECOR);
  for (const side of [-1, 1]) {
    const post: Vec3 = [x + side * (width / 2 - 0.1), floor + TOP + LIFT / 2, back];
    b.box('lab-graphite', post, [0.03, LIFT, 0.03], DECOR);
  }
  const front = back + 0.016;
  b.sign({
    text: title,
    position: [x, low + height - 0.115, front + 0.004],
    rotation: [0, 0, 0],
    width: 1.5,
    height: 0.18,
  });
  const button = (index: number, text: string, action: string, experiment: string | null) => {
    const [column, row] = [index % COLUMNS, Math.floor(index / COLUMNS)];
    const at: Vec3 = [
      x - width / 2 + BUTTON.gap + BUTTON.wide / 2 + column * step,
      low + height - 0.24 - BUTTON.height / 2 - row * (BUTTON.height + BUTTON.gap),
      front,
    ];
    const size: Vec3 = [BUTTON.wide, BUTTON.height, 0.012];
    b.box(experiment ? 'lab-petrol' : 'lab-red', at, size, DECOR);
    b.sign({
      text,
      position: [at[0], at[1], at[2] + 0.009],
      rotation: [0, 0, 0],
      width: BUTTON.wide - 0.06,
      height: BUTTON.height - 0.03,
    });
    const reach = (BUTTON.height + BUTTON.gap) / 2;
    b.stations.push({
      kind: 'experiment',
      table: id,
      experiment,
      action,
      reach: ACROSS,
      bounds: {
        min: [at[0] - step / 2, at[1] - reach, at[2] - 0.03],
        max: [at[0] + step / 2, at[1] + reach, at[2] + 0.05],
      },
    });
  };
  experiments.forEach(({ name, id: key }, i) => button(i, name, `Poner en la mesa: ${name}`, key));
  button(experiments.length, 'Recoger la mesa', 'Recoger el experimento', null);
}

export const buildBoards = (b: LevelBuilder): void =>
  themedTables.forEach((table) => buildBoard(b, table));
