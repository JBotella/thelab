import type { Transform } from './math';
import type { LensSize } from './lens';
import type { Outline } from './outline';
import type { ShellRing } from './shell';

/**
 * Descripción geométrica neutra. El renderizado la convierte en mallas y la física en
 * colliders, de modo que lo que se ve y lo que colisiona nunca se definen por separado.
 * Todas las formas están centradas en su origen y alineadas con el eje Y.
 */
export type Shape =
  | {
      readonly kind: 'box';
      readonly width: number;
      readonly height: number;
      readonly depth: number;
    }
  | { readonly kind: 'sphere'; readonly radius: number }
  | { readonly kind: 'cylinder'; readonly radius: number; readonly height: number }
  | { readonly kind: 'cone'; readonly radius: number; readonly height: number }
  | {
      readonly kind: 'tube';
      readonly radius: number;
      readonly innerRadius: number;
      readonly height: number;
    }
  /** Pared hueca redonda, abierta por los dos lados: su radio cambia con la altura. */
  | { readonly kind: 'shell'; readonly rings: readonly ShellRing[] }
  | {
      readonly kind: 'gear';
      readonly teeth: number;
      readonly module: number;
      readonly height: number;
      /** Engranaje cónico: no choca con otros engranajes, porque se cruzan donde engranan. */
      readonly bevel?: boolean;
      /**
       * Cónico: arriba mide esta fracción de lo que mide abajo. Los dientes se estrechan y pierden
       * altura hacia el vértice del cono, como en uno de verdad. Sin esto, 1: es recto.
       */
      readonly taper?: number;
    }
  | ({ readonly kind: 'lens' } & LensSize)
  /** Barra de base triangular a lo largo de Y, con un vértice hacia +Z. */
  | { readonly kind: 'prism'; readonly side: number; readonly height: number }
  /** Contorno plano, en X y Z, con grosor en Y. Los agujeros lo atraviesan. */
  | {
      readonly kind: 'extrusion';
      readonly outline: Outline;
      readonly holes: readonly Outline[];
      readonly height: number;
    }
  /** Contorno de radio y altura, que da una vuelta alrededor de Y. */
  | { readonly kind: 'revolution'; readonly outline: Outline }
  /** Rampa: sube hacia -Z, con la cara vertical en ese extremo. */
  | {
      readonly kind: 'wedge';
      readonly width: number;
      readonly height: number;
      readonly depth: number;
    };

export interface PlacedShape extends Transform {
  readonly shape: Shape;
  /** Rueda de un coche o palas de una hélice: en marcha pesa pero no choca, y se dibuja girando. */
  readonly wheel?: boolean;
}
