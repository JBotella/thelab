import { getMaterial, type MaterialId } from './catalog';

/** kg de cada metal puro. */
export type Recipe = Partial<Record<MaterialId, number>>;

/** De qué está hecha cada aleación, en partes de su masa. */
const ALLOYS: Partial<Record<MaterialId, Recipe>> = {
  bronze: { copper: 0.88, tin: 0.12 },
  brass: { copper: 0.65, zinc: 0.35 },
  solder: { tin: 0.6, lead: 0.4 },
  'rose-gold': { gold: 0.75, copper: 0.25 },
};

/** Lo que sale al mezclar dos metales: el segundo, entre `from` y `to` de la masa. */
const MIXTURES = [
  { base: 'copper', added: 'tin', from: 0.03, to: 0.35, gives: 'bronze' },
  { base: 'copper', added: 'zinc', from: 0.05, to: 0.5, gives: 'brass' },
  { base: 'tin', added: 'lead', from: 0.1, to: 0.9, gives: 'solder' },
  { base: 'gold', added: 'copper', from: 0.05, to: 0.6, gives: 'rose-gold' },
] as const satisfies readonly {
  base: MaterialId;
  added: MaterialId;
  from: number;
  to: number;
  gives: MaterialId;
}[];
/** Parte de otros metales que se perdona: la chatarra nunca es pura. */
const IMPURE = 0.05;

const totalOf = (recipe: Recipe) => Object.values(recipe).reduce((sum, kg) => sum + kg, 0);
const entriesOf = (recipe: Recipe) => Object.entries(recipe) as [MaterialId, number][];

/** Los metales puros que hay en `kg` de un material. */
export function partsOf(material: MaterialId, kg: number): Recipe {
  const recipe = ALLOYS[material] ?? { [material]: 1 };
  return Object.fromEntries(entriesOf(recipe).map(([id, share]) => [id, share * kg]));
}

export const scaled = (recipe: Recipe, by: number): Recipe =>
  Object.fromEntries(entriesOf(recipe).map(([id, kg]) => [id, kg * by]));

export function mixed(a: Recipe, b: Recipe): Recipe {
  const sum: Recipe = { ...a };
  for (const [id, kg] of entriesOf(b)) sum[id] = (sum[id] ?? 0) + kg;
  return sum;
}

/** Material que resulta: una aleación conocida o, si no, el metal del que más hay. */
export function alloyOf(recipe: Recipe): MaterialId {
  const total = totalOf(recipe);
  const share = (id: MaterialId) => (recipe[id] ?? 0) / total;
  const known = MIXTURES.find(({ base, added, from, to }) => {
    const both = share(base) + share(added);
    const part = share(added) / both;
    return both > 1 - IMPURE && part >= from && part <= to;
  });
  if (known) return known.gives;
  return entriesOf(recipe).reduce((most, one) => (one[1] > most[1] ? one : most))[0];
}

/** m³ que ocupa la mezcla. */
export const volumeOfMix = (recipe: Recipe): number =>
  totalOf(recipe) / getMaterial(alloyOf(recipe)).physical.density;
