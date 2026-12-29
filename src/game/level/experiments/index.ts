import { quatFromEuler, type Transform } from '@/core/math';
import type { PartCategory } from '@/entities/types';
import { gases } from '@/experiments/gases';
import { waves } from '@/experiments/waves';
import { separation } from '@/experiments/separation';
import { ground } from '@/experiments/ground';
import { biology } from '@/experiments/biology';
import { quantum } from '@/experiments/quantum';
import { fireproof, shooting } from '@/experiments/ballistics';
import { magnetic } from '@/experiments/magnetic';
import { TOP } from '../benches';
import type { Experiment } from '@/experiments/Bench';
import { measuring } from '@/experiments/measuring';
import { onTable, TABLES, type TableSpot } from './tables';

export { buildExperiment, type Experiment } from '@/experiments/Bench';

/** Una mesa con su tema: los botones de su cartel montan en ella un experimento. */
export interface ThemedTable extends TableSpot {
  readonly category: PartCategory;
  readonly experiments: readonly Experiment[];
}

export const themedTables: readonly ThemedTable[] = [
  { ...TABLES.measure, category: 'measure', experiments: measuring },
  { ...TABLES.magnetism, category: 'magnetism', experiments: magnetic },
  { ...TABLES.waves, category: 'waves', experiments: waves },
  { ...TABLES.separation, category: 'separation', experiments: separation },
  { ...TABLES.ground, category: 'ground', experiments: ground },
  { ...TABLES.biology, category: 'biology', experiments: biology },
  { ...TABLES.quantum, category: 'quantum', experiments: quantum },
  { ...TABLES.shooting, category: 'ballistics', experiments: shooting },
  { ...TABLES.fireproof, category: 'ballistics', experiments: fireproof },
  { ...TABLES.gases, category: 'gases', experiments: gases },
];

export const findExperiment = (id: string) =>
  themedTables
    .flatMap((table) => table.experiments.map((experiment) => ({ table, experiment })))
    .find(({ experiment }) => experiment.id === id);

/** m hacia quien mira: las mesas son hondas, y de cerca se ve mejor. */
const FORWARD = 0.35;

/** Donde queda en el laboratorio el origen de un experimento. */
export const originOf = (table: TableSpot): Transform => ({
  position: onTable(table, [0, TOP, FORWARD]),
  rotation: quatFromEuler(0, table.yaw, 0),
});
