/** Aplastar despacio, entre dos placas, algo de altura `height` y área `area`: qué fuerza opone. */

interface Solid {
  /** m y m² antes de empezar. */
  readonly height: number;
  readonly area: number;
  /** Pa: lo rígido que es y lo que aguanta antes de ceder. */
  readonly young: number;
  readonly yields: number;
}

export type Crushable = {
  readonly name: string;
  readonly is: string;
  /** m del lado más ancho: solo hace falta si es baja y ancha. */
  readonly wide?: number;
} & (
  | (Solid & {
      /** Fluye sin romperse: se ensancha, y cada vez cuesta más. `hardens` en Pa. */
      readonly kind: 'ductile';
      readonly hardens: number;
      readonly exponent: number;
    })
  /** Se rompe de golpe. `rubble`: parte de la fuerza que aguanta ya en trozos. */
  | (Solid & { readonly kind: 'brittle'; readonly rubble: number })
  /** Lleno de huecos: cede casi sin subir la fuerza hasta que se cierran, en `packs`. */
  | (Solid & { readonly kind: 'cellular'; readonly packs: number })
  /** Vuelve a su sitio. */
  | (Omit<Solid, 'yields'> & { readonly kind: 'rubber' })
  /** Una estructura, con su curva medida: parte de la altura que ha bajado, y N. */
  | {
      readonly kind: 'structure';
      readonly height: number;
      readonly area: number;
      readonly curve: readonly (readonly [number, number])[];
      /** N a los que cede. */
      readonly yieldsAt: number;
    }
);

/** El acero contra el acero, con algo de grasa: lo que se agarran las caras a las placas. */
const GRIP = 0.12;

/** N para dejarlo en `1 - strain` de su altura. `broken`: ya se ha roto. */
export function crushForce(one: Crushable, strain: number, broken = false): number {
  const e = Math.min(0.995, Math.max(0, strain));
  if (one.kind === 'structure') {
    const { curve } = one;
    const next = curve.findIndex(([at]) => at >= e);
    if (next < 0) return curve.at(-1)![1];
    if (next === 0) return curve[0]![1];
    const [[a, low], [b, high]] = [curve[next - 1]!, curve[next]!];
    return low + ((high - low) * (e - a)) / (b - a);
  }
  const { area } = one;
  if (one.kind === 'rubber') {
    // Neo-hookeano, con un módulo de cizalla de E/3.
    const left = 1 - e;
    return (one.young / 3) * area * (1 / left ** 2 - left);
  }
  const elastic = one.young * e;
  if (one.kind === 'brittle') {
    if (!broken) return Math.min(elastic, one.yields) * area;
    // Los trozos se van compactando.
    return one.yields * area * one.rubble * (1 + 30 * e ** 8);
  }
  if (elastic <= one.yields) return elastic * area;
  if (one.kind === 'cellular') return one.yields * area * (1 + 0.3 * e + 3 * (e / one.packs) ** 14);
  const real = -Math.log(1 - e);
  const flow =
    one.yields + one.hardens * Math.max(0, real - one.yields / one.young) ** one.exponent;
  // No pierde volumen: lo que baja, ensancha.
  const wide = area / (1 - e);
  const radius = Math.sqrt(wide / Math.PI);
  return flow * wide * (1 + (2 * GRIP * radius) / (3 * one.height * (1 - e)));
}

/** N a los que deja de volver a su sitio; null si siempre vuelve. */
export function yieldForce(one: Crushable): number | null {
  if (one.kind === 'rubber') return null;
  return one.kind === 'structure' ? one.yieldsAt : one.yields * one.area;
}
/** Parte de su altura que baja hasta ceder. */
export function yieldStrain(one: Crushable): number {
  if (one.kind === 'rubber') return Infinity;
  if (one.kind !== 'structure') return one.yields / one.young;
  const { curve, yieldsAt } = one;
  const next = curve.findIndex(([, force]) => force >= yieldsAt);
  const [[a, low], [b, high]] = [curve[next - 1]!, curve[next]!];
  return a + ((b - a) * (yieldsAt - low)) / (high - low);
}

const round = (diameter: number) => (Math.PI * diameter ** 2) / 4;

/** Lo que se pone en la prensa. Los valores son los típicos de cada material. */
export const CRUSHABLES: readonly Crushable[] = [
  {
    ...{ name: 'Cilindro de acero', is: 'steel', kind: 'ductile', height: 0.25, area: round(0.2) },
    ...{ young: 200e9, yields: 250e6, hardens: 480e6, exponent: 0.5 },
  },
  {
    ...{ name: 'Cilindro de aluminio', is: 'aluminium', kind: 'ductile' },
    ...{ height: 0.25, area: round(0.2) },
    ...{ young: 69e9, yields: 95e6, hardens: 120e6, exponent: 0.4 },
  },
  {
    ...{ name: 'Cubo de hormigón', is: 'concrete', kind: 'brittle', height: 0.3, area: 0.09 },
    // Aquí baja más que de verdad antes de romper: incluye lo que ceden las caras al asentarse.
    ...{ young: 12e9, yields: 30e6, rubble: 0.06 },
  },
  {
    ...{ name: 'Taco de madera', is: 'wood', kind: 'cellular', height: 0.3, area: 0.0625 },
    // A lo largo de la veta.
    ...{ young: 4e9, yields: 40e6, packs: 0.62 },
  },
  {
    ...{ name: 'Taco de goma', is: 'rubber', kind: 'rubber', height: 0.25, area: round(0.3) },
    young: 4e6,
  },
  {
    ...{ name: 'Cubo de corcho blanco', is: 'foam', kind: 'cellular', height: 0.5, area: 0.25 },
    ...{ young: 5e6, yields: 0.12e6, packs: 0.7 },
  },
  {
    ...{ name: 'Sandía', is: 'melon', kind: 'brittle', height: 0.3, area: 0.02 },
    ...{ young: 2e6, yields: 0.2e6, rubble: 0.12 },
  },
  {
    ...{ name: 'Coche', is: 'car', kind: 'structure', height: 1.42, area: 7.2 },
    yieldsAt: 50e3,
    curve: [
      [0, 0],
      [0.03, 50e3],
      [0.1, 62e3],
      [0.34, 70e3],
      [0.45, 160e3],
      [0.58, 380e3],
      [0.68, 900e3],
      [0.77, 2.6e6],
      [0.84, 8e6],
      [0.9, 22e6],
    ],
  },
];
