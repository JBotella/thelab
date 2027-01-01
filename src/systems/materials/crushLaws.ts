import { volumeOf, type Bounds } from '@/core/geometry';
import type { PlacedShape } from '@/core/shapes';
import type { MaterialId } from '@/materials/catalog';
import type { Crushable } from './crushing';

/** Cómo opone fuerza cada material al aplastarlo. En Pa; los valores son los típicos. */
type Law =
  | {
      readonly kind: 'ductile';
      readonly young: number;
      readonly yields: number;
      readonly hardens: number;
      readonly exponent: number;
    }
  | {
      readonly kind: 'brittle';
      readonly young: number;
      readonly yields: number;
      readonly rubble: number;
    }
  | {
      readonly kind: 'cellular';
      readonly young: number;
      readonly yields: number;
      readonly packs: number;
    }
  | { readonly kind: 'rubber'; readonly young: number };

const ductile = (young: number, yields: number, hardens: number, exponent: number): Law => ({
  ...{ kind: 'ductile', young: young * 1e9, yields: yields * 1e6 },
  ...{ hardens: hardens * 1e6, exponent },
});
const brittle = (young: number, yields: number, rubble: number): Law => ({
  ...{ kind: 'brittle', young: young * 1e9, yields: yields * 1e6, rubble },
});
const cellular = (young: number, yields: number, packs: number): Law => ({
  ...{ kind: 'cellular', young: young * 1e6, yields: yields * 1e6, packs },
});

const GLASS = brittle(60, 500, 0.03);
const PLASTIC = ductile(2.2, 45, 40, 0.5);
const LAWS: Partial<Record<MaterialId, Law>> = {
  steel: ductile(200, 250, 480, 0.5),
  aluminium: ductile(69, 95, 120, 0.4),
  copper: ductile(117, 70, 310, 0.5),
  tin: ductile(50, 12, 30, 0.3),
  lead: ductile(16, 8, 20, 0.3),
  gold: ductile(78, 40, 180, 0.4),
  zinc: ductile(100, 110, 200, 0.2),
  bronze: ductile(105, 150, 400, 0.4),
  brass: ductile(100, 120, 450, 0.45),
  solder: ductile(30, 30, 40, 0.2),
  'rose-gold': ductile(90, 200, 400, 0.4),
  plastic: PLASTIC,
  'plastic-white': PLASTIC,
  acrylic: brittle(3, 110, 0.1),
  glass: GLASS,
  'flint-glass': GLASS,
  mirror: GLASS,
  ceramic: brittle(70, 300, 0.05),
  silicon: brittle(130, 1000, 0.03),
  'circuit-board': brittle(20, 300, 0.1),
  // Como el cubo de serie.
  concrete: brittle(12, 30, 0.06),
  ice: brittle(5, 8, 0.1),
  wood: cellular(4000, 40, 0.62),
  cardboard: cellular(8, 0.3, 0.75),
  paper: cellular(200, 5, 0.45),
  foam: cellular(5, 0.12, 0.7),
  rubber: { kind: 'rubber', young: 4e6 },
  latex: { kind: 'rubber', young: 1.5e6 },
  'ballistic-gel': { kind: 'rubber', young: 0.12e6 },
};
/** Los que se pueden poner a medida en la prensa. */
export const CRUSH_MATERIALS = Object.keys(LAWS) as readonly MaterialId[];
/** Lo que no está en la tabla se porta como un metal corriente. */
export const lawOf = (id: string): Law => LAWS[id as MaterialId] ?? ductile(100, 150, 300, 0.4);

/** Una pieza del laboratorio, tal y como está colocada. */
export interface PlacedPiece {
  readonly materialId: MaterialId;
  /** En las medidas del laboratorio. */
  readonly shapes: readonly PlacedShape[];
}

/** Formas sin huecos: se aplastan como un bloque de su volumen. */
const SOLID = new Set(['box', 'sphere', 'cylinder', 'cone', 'wedge', 'prism', 'lens']);

/** Aplastar unas piezas que ocupan esa caja. Varias juntas se miran como un bloque con huecos. */
export function crushableOf(
  name: string,
  pieces: readonly PlacedPiece[],
  { min, max }: Bounds,
): Crushable {
  const height = max[1] - min[1];
  const wide = Math.max(max[0] - min[0], max[2] - min[2]);
  const parts = pieces.map(({ materialId, shapes }) => ({
    law: lawOf(materialId),
    volume: shapes.reduce((sum, { shape }) => sum + volumeOf(shape), 0),
  }));
  const volume = parts.reduce((sum, part) => sum + part.volume, 0);
  const only = pieces.length === 1 && pieces[0]!.shapes.length === 1 ? pieces[0]! : null;
  if (only && SOLID.has(only.shapes[0]!.shape.kind))
    return { name, is: 'own', wide, height, area: volume / height, ...lawOf(only.materialId) };
  // Gibson y Ashby: un sólido con huecos cede con mucha menos fuerza, hasta que se cierran.
  const area = (max[0] - min[0]) * (max[2] - min[2]);
  const full = Math.min(1, volume / (area * height));
  const mean = (of: (law: Law) => number) =>
    parts.reduce((sum, part) => sum + of(part.law) * part.volume, 0) / volume;
  return {
    ...{ name, is: 'own', kind: 'cellular', wide, height, area },
    young: mean(({ young }) => young) * full ** 2,
    yields: 0.3 * mean((law) => (law.kind === 'rubber' ? law.young / 3 : law.yields)) * full ** 1.5,
    packs: Math.min(0.95, Math.max(0.2, 1 - 1.4 * full)),
  };
}
