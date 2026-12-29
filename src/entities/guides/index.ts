import { astronomy } from './astronomy';
import { automation } from './automation';
import { chemistry } from './chemistry';
import { drones } from './drones';
import { construction } from './construction';
import { electricity } from './electricity';
import { electronics } from './electronics';
import { fluids } from './fluids';
import { waves } from './waves';
import { separation } from './separation';
import { ground } from './ground';
import { biology } from './biology';
import { quantum } from './quantum';
import { ballistics } from './ballistics';
import { gases } from './gases';
import { links } from './links';
import { magnetism } from './magnetism';
import { measure } from './measure';
import { mechanics } from './mechanics';
import { optics } from './optics';
import type { Guides } from './types';

export type { Guide } from './types';

/** Todo componente registrado, y toda unión, tiene su ficha: lo comprueba guides.test.ts. */
export const guides: Guides = {
  ...construction,
  ...mechanics,
  ...drones,
  ...electricity,
  ...electronics,
  ...automation,
  ...optics,
  ...fluids,
  ...chemistry,
  ...astronomy,
  ...measure,
  ...magnetism,
  ...gases,
  ...ballistics,
  ...quantum,
  ...biology,
  ...ground,
  ...separation,
  ...waves,
  ...links,
};
