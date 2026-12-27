import type { Vec3 } from '@/core/math';
import { placePart } from '@/editor/mounting';
import { rescaleEntity } from '@/editor/transform';
import type { ConnectionRecord } from '@/entities/connections';
import { createEntity } from '@/entities/registry';
import { INDICATORS, SUBSTANCES } from '@/entities/substances';
import type { EntityRecord } from '@/entities/types';
import { benchScaleOf } from '@/entities/benchScale';
import { CHEMISTRY_BENCH } from './benches';

const UP: Vec3 = [0, 1, 0];
/** Tablero de la mesa de química. */
const TOP = 0.92;

const SCALE = benchScaleOf([{ type: 'chemistry.burette' }, { type: 'chemistry.beaker' }]);

const substance = (name: string) => SUBSTANCES.findIndex((item) => item.name === name);

/** En la mesa de química, una valoración: sosa en la bureta y ácido con indicador en el vaso. */
export function createSampleChemistry(): {
  entities: EntityRecord[];
  connections: ConnectionRecord[];
} {
  const [x, z] = [CHEMISTRY_BENCH.x + 0.2, CHEMISTRY_BENCH.z - 0.15];
  const free = { yaw: Math.PI / 2, grid: null };
  const burette = placePart(
    rescaleEntity(
      createEntity('chemistry.burette', {
        params: { substance: substance('Sosa cáustica'), concentration: 1 },
      }),
      SCALE,
    ),
    { target: null, point: [x, TOP, z], normal: UP },
    free,
    [],
  ).entity;
  const foot = burette.transform.position[1] - burette.params.height! * 0.47;
  const beaker = placePart(
    rescaleEntity(
      createEntity('chemistry.beaker', {
        params: {
          substance: substance('Ácido clorhídrico'),
          indicator: INDICATORS.indexOf('Universal'),
        },
      }),
      SCALE,
    ),
    { target: burette, point: [x, foot, burette.transform.position[2]], normal: UP },
    free,
    [burette],
  );
  return {
    entities: [burette, beaker.entity],
    connections: beaker.connection ? [beaker.connection] : [],
  };
}
