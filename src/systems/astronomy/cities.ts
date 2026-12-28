/** Sitio de la Tierra desde el que se mira el cielo. */
export interface Place {
  readonly name: string;
  /** Grados: norte y este, positivos. */
  readonly latitude: number;
  readonly longitude: number;
  /** Huso, como «Europe/Madrid». null: se usa la hora solar. */
  readonly zone: string | null;
}

const list = (
  zone: string,
  country: string,
  cities: readonly (readonly [string, number, number])[],
): Place[] =>
  cities.map(([city, latitude, longitude]) => ({
    name: `${city}, ${country}`,
    latitude,
    longitude,
    zone,
  }));

/** Para cuando no hay internet: las capitales de provincia y las ciudades más conocidas. */
export const CITIES: readonly Place[] = [
  ...list('Europe/Madrid', 'España', [
    ['Madrid', 40.42, -3.7],
    ['Barcelona', 41.39, 2.16],
    ['Valencia', 39.47, -0.38],
    ['Sevilla', 37.38, -5.97],
    ['Zaragoza', 41.66, -0.88],
    ['Málaga', 36.72, -4.42],
    ['Murcia', 37.99, -1.13],
    ['Palma', 39.57, 2.65],
    ['Bilbao', 43.26, -2.93],
    ['Alicante', 38.35, -0.48],
    ['Córdoba', 37.89, -4.77],
    ['Valladolid', 41.66, -4.72],
    ['Vigo', 42.23, -8.72],
    ['A Coruña', 43.37, -8.4],
    ['Gijón', 43.54, -5.66],
    ['Oviedo', 43.36, -5.84],
    ['Granada', 37.19, -3.6],
    ['Vitoria', 42.85, -2.67],
    ['Pamplona', 42.82, -1.64],
    ['Almería', 36.84, -2.46],
    ['San Sebastián', 43.31, -1.97],
    ['Burgos', 42.34, -3.7],
    ['Santander', 43.46, -3.8],
    ['Castellón de la Plana', 39.99, -0.05],
    ['Albacete', 39, -1.86],
    ['Logroño', 42.47, -2.45],
    ['Badajoz', 38.88, -6.97],
    ['Salamanca', 40.97, -5.66],
    ['Huelva', 37.26, -6.95],
    ['Lleida', 41.62, 0.62],
    ['Tarragona', 41.12, 1.25],
    ['León', 42.6, -5.57],
    ['Cádiz', 36.53, -6.29],
    ['Jaén', 37.77, -3.79],
    ['Ourense', 42.34, -7.86],
    ['Girona', 41.98, 2.82],
    ['Lugo', 43.01, -7.56],
    ['Cáceres', 39.48, -6.37],
    ['Guadalajara', 40.63, -3.17],
    ['Toledo', 39.86, -4.02],
    ['Pontevedra', 42.43, -8.64],
    ['Palencia', 42.01, -4.53],
    ['Ciudad Real', 38.99, -3.93],
    ['Zamora', 41.5, -5.75],
    ['Ávila', 40.66, -4.7],
    ['Cuenca', 40.07, -2.14],
    ['Huesca', 42.14, -0.41],
    ['Segovia', 40.95, -4.12],
    ['Soria', 41.76, -2.46],
    ['Teruel', 40.34, -1.11],
    ['Ceuta', 35.89, -5.31],
    ['Melilla', 35.29, -2.94],
  ]),
  ...list('Atlantic/Canary', 'España', [
    ['Las Palmas de Gran Canaria', 28.1, -15.41],
    ['Santa Cruz de Tenerife', 28.47, -16.25],
  ]),
  ...list('Europe/Lisbon', 'Portugal', [['Lisboa', 38.72, -9.13]]),
  ...list('Europe/Paris', 'Francia', [['París', 48.85, 2.35]]),
  ...list('Europe/London', 'Reino Unido', [['Londres', 51.51, -0.13]]),
  ...list('Europe/Berlin', 'Alemania', [['Berlín', 52.52, 13.41]]),
  ...list('Europe/Rome', 'Italia', [['Roma', 41.89, 12.48]]),
  ...list('Europe/Athens', 'Grecia', [['Atenas', 37.98, 23.73]]),
  ...list('Europe/Oslo', 'Noruega', [['Tromsø', 69.65, 18.96]]),
  ...list('Atlantic/Reykjavik', 'Islandia', [['Reikiavik', 64.15, -21.94]]),
  ...list('Europe/Moscow', 'Rusia', [['Moscú', 55.75, 37.62]]),
  ...list('Africa/Cairo', 'Egipto', [
    ['El Cairo', 30.06, 31.25],
    ['Luxor', 25.7, 32.64],
  ]),
  ...list('Africa/Johannesburg', 'Sudáfrica', [['Ciudad del Cabo', -33.93, 18.42]]),
  ...list('Asia/Kolkata', 'India', [['Bombay', 19.07, 72.88]]),
  ...list('Asia/Shanghai', 'China', [['Pekín', 39.91, 116.4]]),
  ...list('Asia/Tokyo', 'Japón', [['Tokio', 35.69, 139.69]]),
  ...list('Australia/Sydney', 'Australia', [['Sídney', -33.87, 151.21]]),
  ...list('America/New_York', 'Estados Unidos', [['Nueva York', 40.71, -74.01]]),
  ...list('America/Los_Angeles', 'Estados Unidos', [['Los Ángeles', 34.05, -118.24]]),
  ...list('America/Mexico_City', 'México', [['Ciudad de México', 19.43, -99.13]]),
  ...list('America/Havana', 'Cuba', [['La Habana', 23.13, -82.38]]),
  ...list('America/Bogota', 'Colombia', [['Bogotá', 4.61, -74.08]]),
  ...list('America/Guayaquil', 'Ecuador', [['Quito', -0.23, -78.52]]),
  ...list('America/Lima', 'Perú', [['Lima', -12.04, -77.03]]),
  ...list('America/Santiago', 'Chile', [['Santiago', -33.46, -70.65]]),
  ...list('America/Argentina/Buenos_Aires', 'Argentina', [['Buenos Aires', -34.61, -58.38]]),
  ...list('America/Argentina/Ushuaia', 'Argentina', [['Ushuaia', -54.81, -68.3]]),
];

/** Sin mayúsculas ni acentos: «malaga» encuentra Málaga. */
export const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    // En los nombres del catálogo hay espacios que no cortan la línea.
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();

/** Las de la lista cuyo nombre empieza así, o que lo llevan dentro. */
export function findCities(query: string, most = 6): Place[] {
  const wanted = plain(query);
  if (!wanted) return [];
  const rank = ({ name }: Place) => {
    const at = plain(name.split(',')[0]!).indexOf(wanted);
    return at < 0 ? 2 : Math.min(at, 1);
  };
  return CITIES.filter((city) => rank(city) < 2)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, most);
}

export const cityNamed = (name: string): Place =>
  CITIES.find((city) => city.name.startsWith(`${name},`))!;
