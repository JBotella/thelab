import type { PartCategory } from '@/entities/types';
import { TOP } from '../benches';
import type { Experiment } from '@/experiments/Bench';
import { measuring } from '@/experiments/measuring';
import { TABLES, type TableSpot } from './tables';

export { buildExperiment, type Experiment } from '@/experiments/Bench';

/** Una mesa con su tema: los botones de su cartel montan en ella un experimento. */
export interface ThemedTable extends TableSpot {
  readonly category: PartCategory;
  readonly experiments: readonly Experiment[];
}

export const themedTables: readonly ThemedTable[] = [
  { ...TABLES.measure, category: 'measure', experiments: measuring },
];

export const findExperiment = (id: string) =>
  themedTables
    .flatMap((table) => table.experiments.map((experiment) => ({ table, experiment })))
    .find(({ experiment }) => experiment.id === id);

/** Altura del tablero. */
export const topOf = ({ floor }: TableSpot) => floor + TOP;
