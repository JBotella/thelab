import { automation } from './automation';
import { chemistry } from './chemistry';
import { construction } from './construction';
import { electricity } from './electricity';
import { electronics } from './electronics';
import { fluids } from './fluids';
import { links } from './links';
import { mechanics } from './mechanics';
import type { Guides } from './types';

export type { Guide } from './types';

/** Todo componente registrado, y toda unión, tiene su ficha: lo comprueba guides.test.ts. */
export const guides: Guides = {
  ...construction,
  ...mechanics,
  ...electricity,
  ...electronics,
  ...automation,
  ...fluids,
  ...chemistry,
  ...links,
};
