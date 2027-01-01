import { clamp } from '@/core/math';

/** Lo que aguanta una persona sentada a la que aprietan contra el asiento, de la cabeza a los pies. */
export interface Tolerance {
  /** g a los que empieza a perder color la vista, y a los que no llega sangre a la cabeza. */
  readonly greys: number;
  readonly faints: number;
}
export const RELAXED: Tolerance = { greys: 3, faints: 5.5 };
/** Con pantalón que aprieta las piernas y apretando los músculos, como en un caza. */
export const TRAINED: Tolerance = { greys: 6, faints: 9.5 };

/** s que tarda en vaciarse la cabeza, y en volver a llenarse. El cerebro guarda oxígeno para unos pocos. */
const DRAINS = 3.2;
const FILLS = 2;
/** Parte de la sangre con la que se desmaya, y con la que despierta. */
const OUT = 0.1;
const WAKES = 0.6;

/** La sangre que le queda en la cabeza a quien da vueltas. */
export class Pilot {
  /** De 0 a 1. */
  blood = 1;
  isOut = false;

  step(dt: number, g: number, { greys, faints }: Tolerance): void {
    // Un poco por debajo de cero: a más g, antes se vacía.
    const goal = clamp(1 - (g - greys) / (faints - greys), -1, 1);
    const pace = goal < this.blood ? DRAINS : FILLS;
    this.blood = clamp(this.blood + (goal - this.blood) * (1 - Math.exp(-dt / pace)), 0, 1);
    if (this.blood < OUT) this.isOut = true;
    else if (this.blood > WAKES) this.isOut = false;
  }

  /** Color que pierde la vista, y lo que se cierra por los lados, de 0 a 1. */
  get sight(): { readonly grey: number; readonly tunnel: number } {
    return {
      grey: clamp((0.85 - this.blood) / 0.5, 0, 1),
      tunnel: this.isOut ? 1 : clamp((0.6 - this.blood) / 0.5, 0, 1),
    };
  }
}
