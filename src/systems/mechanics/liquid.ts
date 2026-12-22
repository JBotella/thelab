import {
  add,
  compose,
  IDENTITY,
  rotate,
  scale,
  subtract,
  type Transform,
  type Vec3,
} from '@/core/math';
import { depthAt, profileVolume, radiusAt } from '@/core/shell';
import { interiorOf } from '@/entities/interior';
import { getPart } from '@/entities/registry';
import type { EntityRecord, Interior } from '@/entities/types';

/** kg/m³. Las disoluciones pesan algo más, pero aquí todas cuentan como agua. */
const DENSITY = 1000;
/** Rodajas en las que se divide el líquido para repartir su peso. */
const SLICES = 8;

/** Peso repartido alrededor de un centro. */
export interface Load {
  readonly mass: number;
  readonly center: Vec3;
  /** kg·m² alrededor de los ejes X, Y y Z que pasan por su centro. */
  readonly inertia: Vec3;
}

const EMPTY: Load = { mass: 0, center: [0, 0, 0], inertia: [0, 0, 0] };

/** Varios pesos como uno solo. Se pierde lo que está cruzado respecto a los ejes: es muy poco. */
export function combineLoads(loads: readonly Load[]): Load {
  const mass = loads.reduce((sum, load) => sum + load.mass, 0);
  if (mass <= 0) return EMPTY;
  const moment = loads.reduce<Vec3>(
    (sum, load) => add(sum, scale(load.center, load.mass)),
    [0, 0, 0],
  );
  const center = scale(moment, 1 / mass);
  const inertia = loads.reduce<Vec3>(
    (sum, load) => {
      const [x, y, z] = subtract(load.center, center);
      const steiner: Vec3 = [y * y + z * z, x * x + z * z, x * x + y * y];
      return add(sum, add(load.inertia, scale(steiner, load.mass)));
    },
    [0, 0, 0],
  );
  return { mass, center, inertia };
}

/**
 * Líquido de un recipiente lleno hasta `level`, de 0 a 1, en el sistema del cuerpo que lo lleva.
 * Está quieto respecto al recipiente: no se inclina ni chapotea. null si está vacío.
 */
export function liquidLoad(interior: Interior, level: number, offset: Transform): Load | null {
  const { bottom, profile } = interior;
  const depth = depthAt(profile, level);
  if (depth <= 0) return null;
  const slice = depth / SLICES;
  const axis = rotate(offset.rotation, [0, 1, 0]);
  return combineLoads(
    Array.from({ length: SLICES }, (_, i): Load => {
      const y = (i + 0.5) * slice;
      const volume = profileVolume(profile, y + slice / 2) - profileVolume(profile, y - slice / 2);
      const mass = volume * DENSITY;
      const square = radiusAt(profile, y) ** 2;
      const [along, across] = [square / 2, square / 4 + slice ** 2 / 12];
      const inertia = axis.map((n) => mass * (across + (along - across) * n * n));
      const center = compose(offset, { position: [0, bottom + y, 0], rotation: IDENTITY }).position;
      return { mass, center, inertia: inertia as unknown as Vec3 };
    }),
  );
}

/** kg de líquido con los que se ha construido una pieza. */
export function initialLiquidMass(entity: EntityRecord): number {
  const interior = interiorOf(entity);
  if (!interior) return 0;
  const { hydraulic, chemical } = getPart(entity.type);
  const vessel = chemical?.(entity.params);
  const tank = hydraulic?.(entity.params).model;
  const fill = vessel?.kind === 'vessel' ? vessel.fill : tank?.kind === 'tank' ? tank.fill : 0;
  return profileVolume(interior.profile) * fill * DENSITY;
}
