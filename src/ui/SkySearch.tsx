import { useEffect, useState } from 'react';
import { changeSky, usePlanetarium } from '@/state/planetariumStore';
import { closeSettings, useSettingsPanel } from '@/state/settingsStore';
import {
  bodiesOf,
  findBodies,
  goToBody,
  WANDERERS,
  whereIs,
  type SkyBody,
} from '@/state/skySearch';
import { loadSky } from '@/systems/astronomy/skyCatalog';

/** Se cierra el panel para verlo. */
function go(body: SkyBody | undefined): void {
  if (!body) return;
  closeSettings();
  goToBody(body);
}

/** Buscador de astros y constelaciones: lleva la vista hasta ellos. */
export function SkySearch() {
  const days = usePlanetarium((state) => state.days);
  const place = usePlanetarium((state) => state.place);
  const target = usePlanetarium((state) => state.target);
  const isWanted = useSettingsPanel(({ focus }) => focus === 'sky');
  const [bodies, setBodies] = useState(WANDERERS);
  const [query, setQuery] = useState('');
  useEffect(() => {
    let alive = true;
    void loadSky().then((data) => alive && setBodies(bodiesOf(data)));
    return () => {
      alive = false;
    };
  }, []);
  const found = findBodies(bodies, query);
  return (
    <div className="settings__field">
      <label className="settings__label" htmlFor="planetarium-body">
        Buscar en el cielo
        {target && <output>{target.name}</output>}
      </label>
      <input
        id="planetarium-body"
        type="search"
        autoComplete="off"
        autoFocus={isWanted}
        placeholder="Un planeta, una estrella, una constelación…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => event.key === 'Enter' && go(found[0])}
      />
      {query.trim() && (
        <ul className="settings__cities">
          {found.map((body) => (
            <li key={`${body.kind} ${body.name}`}>
              <button type="button" onClick={() => go(body)}>
                {body.name}{' '}
                <small>{`${body.kind}${body.far ? ` a ${body.far}` : ''}. ${whereIs(body, days, place)}`}</small>
              </button>
            </li>
          ))}
          {found.length === 0 && <li>No lo encuentro.</li>}
        </ul>
      )}
      <div className="settings__places" role="group" aria-label="Los más buscados">
        {WANDERERS.map((body) => (
          <button key={body.name} type="button" onClick={() => go(body)}>
            {body.name}
          </button>
        ))}
        {target && (
          <button type="button" onClick={() => changeSky({ target: null })}>
            Quitar la marca
          </button>
        )}
      </div>
      <small>Te lleva a verlo. Si ahora no está en el cielo, a la hora en que se ve mejor.</small>
    </div>
  );
}
