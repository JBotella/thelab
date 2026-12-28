import { findCities, type Place } from '@/systems/astronomy/cities';

/** Buscador de Open-Meteo: gratis, sin clave, con los nombres en español y datos de GeoNames. */
const SERVICE = 'https://geocoding-api.open-meteo.com/v1/search';
const WAIT = 5000;
const MOST = 6;

interface Found {
  readonly name: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly timezone?: string;
  readonly admin1?: string;
  readonly country?: string;
}

const isFound = (value: unknown): value is Found => {
  const { name, latitude, longitude } = (value ?? {}) as Partial<Found>;
  return typeof name === 'string' && Number.isFinite(latitude) && Number.isFinite(longitude);
};

/** Un huso que este navegador no conozca no sirve para dar la hora. */
function knownZone(zone: unknown): string | null {
  if (typeof zone !== 'string') return null;
  try {
    new Intl.DateTimeFormat('es', { timeZone: zone });
    return zone;
  } catch {
    return null;
  }
}

/** De la respuesta del servicio, los sitios que se entienden. */
export function readPlaces(answer: unknown): Place[] {
  const results = (answer as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) return [];
  return results
    .filter(isFound)
    .map(({ name, latitude, longitude, timezone, admin1, country }) => ({
      name: [...new Set([name, admin1, country])].filter(Boolean).join(', '),
      latitude,
      longitude,
      zone: knownZone(timezone),
    }));
}

export interface CityResults {
  readonly places: readonly Place[];
  /** Sin internet solo se ha buscado en la lista propia. */
  readonly offline: boolean;
}

/** Busca una ciudad por su nombre. Lo único que sale a internet es lo que se ha escrito. */
export async function searchCity(query: string, signal: AbortSignal): Promise<CityResults> {
  const name = query.trim();
  if (name.length < 2) return { places: findCities(name), offline: false };
  try {
    const url = `${SERVICE}?${new URLSearchParams({ name, count: String(MOST), language: 'es', format: 'json' })}`;
    const response = await fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(WAIT)]),
      referrerPolicy: 'no-referrer',
      credentials: 'omit',
    });
    if (!response.ok) throw new Error(String(response.status));
    return { places: readPlaces(await response.json()), offline: false };
  } catch (error) {
    // Lo ha cancelado una búsqueda más nueva.
    if (signal.aborted) throw error;
    return { places: findCities(name), offline: true };
  }
}
