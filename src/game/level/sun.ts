import type { Vec3 } from '@/core/math';
import { YARD_CENTER_X } from './dimensions';

/** Centro de lo que cubre la sombra del sol: la nave con sus salas y el patio. */
export const SUN_TARGET: Vec3 = [YARD_CENTER_X, 0, 15];
/** Del suelo hacia el sol, en m. Entra por los lucernarios y por la persiana. */
export const SUN_OFFSET: Vec3 = [15, 40, 10];
