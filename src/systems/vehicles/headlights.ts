import type { Weather } from '@/entities/weather';

/**
 * Si van encendidos los faros. `chosen`: lo que ha elegido el jugador; null si no los ha tocado, y
 * entonces se encienden solos al conducir de noche o con lluvia.
 */
export const headlightsOn = (
  chosen: boolean | null,
  driving: boolean,
  { dark, rain }: Pick<Weather, 'dark' | 'rain'>,
): boolean => chosen ?? (driving && (dark || rain > 0));
