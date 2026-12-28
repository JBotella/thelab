import { plain } from './cities';

/** ° de lado de la foto que abarca un campo entero. */
export const WIDE_PHOTO = 1.1;

/** Fotos de algo lejano, en `public/telescopio`, con sus ° de lado: la de alrededor y, si es pequeño, una de cerca. */
export function photosOf(name: string, long: number): { file: string; wide: number }[] {
  const file = `./telescopio/${plain(name).replace(/\W+/g, '-')}`;
  const all = [{ file: `${file}.jpg`, wide: WIDE_PHOTO }];
  if (long < 20) all.push({ file: `${file}-cerca.jpg`, wide: Math.max(0.06, (long * 2.4) / 60) });
  return all;
}
