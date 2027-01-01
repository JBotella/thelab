/** Lo que se pone delante del láser. Las medidas, en m. */
export type Target =
  | { readonly kind: 'slit' | 'wire' | 'hole'; readonly width: number }
  | { readonly kind: 'pair'; readonly width: number; readonly apart: number }
  | { readonly kind: 'grating'; readonly apart: number }
  /** Dos caminos que se vuelven a juntar; `path`, lo que les falta para medir lo mismo. */
  | { readonly kind: 'interferometer'; readonly path: number };

const sinc2 = (x: number) => (Math.abs(x) < 1e-6 ? 1 : (Math.sin(x) / x) ** 2);
/** Función de Bessel J₁, por su integral. */
export function bessel1(x: number): number {
  const steps = 24 + Math.ceil(Math.abs(x));
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const t = ((i + 0.5) / steps) * Math.PI;
    sum += Math.cos(t - x * Math.sin(t));
  }
  return sum / steps;
}

/** m de radio del haz al llegar a la pantalla, sin nada delante. */
export const BEAM = 0.005;
const spot = (off: number) => Math.exp(-2 * (off / BEAM) ** 2);

/** Ángulo de cada máximo de una red: el orden 0 va recto. Más allá de 90° no hay. */
export function orders(apart: number, wavelength: number): number[] {
  const most = Math.floor(apart / wavelength);
  return Array.from({ length: most * 2 + 1 }, (_, i) =>
    Math.asin(((i - most) * wavelength) / apart),
  );
}

/** Luz en un punto de la pantalla, de 0 a 1, a `off` m del centro y `away` m del objeto. */
export function brightness(target: Target, wavelength: number, off: number, away: number): number {
  const sine = off / Math.hypot(off, away);
  const phase = (length: number) => (Math.PI * length * sine) / wavelength;
  switch (target.kind) {
    case 'slit':
      return sinc2(phase(target.width));
    case 'wire':
      // Lo mismo que una rendija igual de ancha (Babinet), y en el centro el haz que pasa de largo.
      return Math.min(1, 0.25 * sinc2(phase(target.width)) + spot(off));
    case 'pair':
      return sinc2(phase(target.width)) * Math.cos(phase(target.apart)) ** 2;
    case 'hole': {
      const x = phase(target.width);
      return Math.abs(x) < 1e-6 ? 1 : ((2 * bessel1(x)) / x) ** 2;
    }
    case 'grating':
      return orders(target.apart, wavelength).reduce((sum, angle, i, all) => {
        const order = i - (all.length - 1) / 2;
        // Rayas igual de anchas que los huecos: los órdenes pares casi no salen.
        return sum + sinc2((Math.PI * order) / 2.4) * spot(off - away * Math.tan(angle));
      }, 0);
    case 'interferometer': {
      const wide = Math.exp(-2 * (off / 0.12) ** 2);
      return (
        wide * Math.cos(((2 * Math.PI) / wavelength) * target.path * Math.cos(off / away)) ** 2
      );
    }
  }
}

/** Dibuja anillos, y no una fila de manchas. */
export const isRound = ({ kind }: Target): boolean => kind === 'hole' || kind === 'interferometer';

/** m en la pantalla del centro a lo primero que se puede medir con una regla. */
export function firstMark(target: Target, wavelength: number, away: number): number | null {
  const at = (sine: number) => (sine < 1 ? away * Math.tan(Math.asin(sine)) : null);
  switch (target.kind) {
    case 'slit':
    case 'wire':
      return at(wavelength / target.width);
    case 'hole':
      return at((1.2197 * wavelength) / target.width);
    case 'pair':
    case 'grating':
      return at(wavelength / target.apart);
    case 'interferometer':
      return null;
  }
}
