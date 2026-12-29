import type { Vec3 } from '@/core/math';

/**
 * Lo que es un imán, en el sistema de su pieza: un cilindro, o algo de la misma sección, magnetizado
 * a lo largo de un eje.
 */
export interface MagnetModel {
  readonly center: Vec3;
  /** Unitario, del polo sur al polo norte. */
  readonly axis: Vec3;
  readonly length: number;
  /** m del cilindro con su misma sección. */
  readonly radius: number;
  /** T de su material: lo que tendría dentro sin perder nada por los extremos. */
  readonly remanence: number;
}

/** Bobina: un imán mientras pasa corriente, de `+` a `−`. */
export interface CoilModel extends Omit<MagnetModel, 'remanence'> {
  readonly turns: number;
  /** Lleva hierro dentro. */
  readonly core: boolean;
}

/** Conductor recto por el que pasa corriente, de `+` a `−`. */
export interface StraightWire {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly radius: number;
}
