import type { Vec3 } from '@/core/math';
import { TOP } from '../benches';
import { DECOR, type LevelBuilder } from '../LevelBuilder';
import { themedTables, type ThemedTable } from '.';
import { onTable } from './tables';

const BUTTON = { height: 0.15, gap: 0.05, wide: 0.92 } as const;
const MOST_COLUMNS = 4;
/** m del tablero al borde de abajo del cartel: deja ver lo que hay detrás. */
const LIFT = 0.4;
/** Se eligen también desde el otro lado de la mesa. */
const ACROSS = 6;
/** m del centro de la mesa al cartel, clavado en la pared. */
const BACK = -0.84;
/** m del suelo al centro del nombre, por encima del cartel. */
const NAME_HEIGHT = 2.3;

/** Cartel de una mesa, en la pared: un botón por experimento y, encima, su nombre. */
function buildBoard(b: LevelBuilder, table: ThemedTable): void {
  const { title, id, experiments, yaw, length } = table;
  const step = BUTTON.wide + BUTTON.gap;
  // Nunca más ancho que su mesa.
  const columns = Math.min(MOST_COLUMNS, Math.floor((length - BUTTON.gap) / step));
  const rows = Math.ceil((experiments.length + 1) / columns);
  const width = columns * step + BUTTON.gap;
  const height = BUTTON.gap + rows * (BUTTON.height + BUTTON.gap);
  const low = TOP + LIFT;
  const front = BACK + 0.016;
  const rotation: Vec3 = [0, yaw, 0];
  const place = (at: Vec3) => onTable(table, at);
  const flat = { ...DECOR, rotation };
  b.box('lab-graphite', place([0, low + height / 2, BACK]), [width, height, 0.03], flat);
  b.sign({
    text: title,
    position: place([0, NAME_HEIGHT, front + 0.004]),
    rotation,
    width: 2.8,
    height: 0.42,
  });
  const button = (index: number, text: string, action: string, experiment: string | null) => {
    const [column, row] = [index % columns, Math.floor(index / columns)];
    const [along, y] = [
      BUTTON.gap - width / 2 + BUTTON.wide / 2 + column * step,
      low + height - BUTTON.gap - BUTTON.height / 2 - row * (BUTTON.height + BUTTON.gap),
    ];
    const size: Vec3 = [BUTTON.wide, BUTTON.height, 0.012];
    b.box(experiment ? 'lab-petrol' : 'lab-red', place([along, y, front]), size, flat);
    b.sign({
      text,
      position: place([along, y, front + 0.009]),
      rotation,
      width: BUTTON.wide - 0.06,
      height: BUTTON.height - 0.03,
    });
    const reach = (BUTTON.height + BUTTON.gap) / 2;
    const corners = [
      place([along - step / 2, y - reach, front - 0.03]),
      place([along + step / 2, y + reach, front + 0.05]),
    ] as const;
    const pick = (choose: typeof Math.min) =>
      corners[0].map((value, axis) => choose(value, corners[1][axis]!)) as unknown as Vec3;
    b.stations.push({
      kind: 'experiment',
      table: id,
      experiment,
      action,
      reach: ACROSS,
      bounds: { min: pick(Math.min), max: pick(Math.max) },
    });
  };
  experiments.forEach(({ name, id: key }, i) => button(i, name, `Poner en la mesa: ${name}`, key));
  button(experiments.length, 'Recoger la mesa', 'Recoger el experimento', null);
}

export const buildBoards = (b: LevelBuilder): void =>
  themedTables.forEach((table) => buildBoard(b, table));
