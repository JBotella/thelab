import { useEffect, useState } from 'react';
import { searchCity, type CityResults } from '@/state/citySearch';
import type { Place } from '@/entities/place';
import { useSettingsPanel } from '@/state/settingsStore';

/** ms sin escribir antes de preguntar. */
const PAUSE = 300;

/** Buscador de un sitio de la Tierra. */
export function CitySearch({
  id,
  shown: name,
  onChoose,
}: {
  id: string;
  /** El que está puesto. */
  shown: string;
  onChoose: (place: Place) => void;
}) {
  const isWanted = useSettingsPanel(({ focus }) => focus === 'city');
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<(CityResults & { readonly query: string }) | null>(null);

  useEffect(() => {
    if (!query.trim()) return;
    const search = new AbortController();
    const timer = window.setTimeout(() => {
      searchCity(query, search.signal).then(
        (results) => setFound({ ...results, query }),
        // Cancelada: ya hay otra en camino.
        () => {},
      );
    }, PAUSE);
    return () => {
      window.clearTimeout(timer);
      search.abort();
    };
  }, [query]);

  const choose = (index: number) => {
    const next = shown?.places[index];
    if (!next) return;
    onChoose(next);
    setQuery('');
    setFound(null);
  };
  const shown = query.trim() ? found : null;
  return (
    <div className="settings__field">
      <label className="settings__label" htmlFor={id}>
        Ciudad
        <output>{name}</output>
      </label>
      <input
        id={id}
        type="search"
        autoComplete="off"
        autoFocus={isWanted}
        placeholder="Buscar una ciudad…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => event.key === 'Enter' && choose(0)}
      />
      {shown && (
        <ul className="settings__cities">
          {shown.places.map(({ name: city, latitude, longitude }, i) => (
            <li key={`${latitude},${longitude}`}>
              <button type="button" onClick={() => choose(i)}>
                {city}
              </button>
            </li>
          ))}
          {shown.places.length === 0 && shown.query === query && <li>No la encuentro.</li>}
        </ul>
      )}
      <small>
        {shown?.offline
          ? 'Sin internet: solo salen las capitales de provincia y algunas ciudades grandes.'
          : 'Lo que escribes aquí se busca en Open-Meteo, con datos de GeoNames.'}
      </small>
    </div>
  );
}
