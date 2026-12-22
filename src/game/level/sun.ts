import type { Vec3 } from '@/core/math';

/** Centro de lo que cubre la sombra del sol: la nave y el patio. */
export const SUN_TARGET: Vec3 = [0, 0, 15];
/** Del suelo hacia el sol, en m. Entra por los lucernarios y por la persiana. */
export const SUN_OFFSET: Vec3 = [15, 40, 10];
