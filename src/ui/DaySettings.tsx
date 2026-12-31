import { useMemo } from 'react';
import type { Place } from '@/entities/place';
import { RULE_LIMITS } from '@/entities/simulation';
import { goToday, settleIn } from '@/state/dayActions';
import { setDay, useRulesNow } from '@/state/daylight';
import { FAMILIAR_PLACES, sunHours } from '@/state/planetariumStore';
import { daysOf } from '@/systems/astronomy/ephemeris';
import { CitySearch } from './CitySearch';
import { clock } from './clock';
import { Slider } from './Slider';

/** Las ciudades se eligen en el buscador: aquí, solo lo que no es ninguna. */
const NO_CITIES = FAMILIAR_PLACES.filter(({ zone }) => zone === null);

const PACES = [
  { name: 'Parado', pace: 0 },
  { name: 'Velocidad real', pace: 1 },
  { name: '1 min/s', pace: 60 },
  { name: '10 min/s', pace: 600 },
  { name: '1 h/s', pace: 3600 },
] as const;
/** min que dura un día entero, los que se pueden elegir. */
const LENGTHS = [1, 60] as const;
const paceOf = (minutes: number) => 1440 / minutes;

/** A qué horas sale y se pone el sol donde está el laboratorio. */
function SunHours({ place, date }: { place: Place; date: string }) {
  const { rise, set } = useMemo(
    // A mediodía es ese día en cualquier reloj.
    () => sunHours(daysOf(new Date(`${date}T12:00:00Z`)) - place.longitude / 360, place),
    [place, date],
  );
  if (rise === null || set === null) return <>Ese día el sol no llega a salir o a ponerse.</>;
  return (
    <>
      El sol sale a las {clock(rise)} y se pone a las {clock(set)}.
    </>
  );
}

/** Qué hora es, lo deprisa que pasa el día y dónde está el laboratorio. */
export function DaySettings() {
  const { hour, pace, place, date } = useRulesNow();
  const length = pace > 0 ? Math.min(LENGTHS[1], Math.max(LENGTHS[0], 1440 / pace)) : 10;
  return (
    <>
      <Slider
        label="Hora"
        value={Math.min(hour, RULE_LIMITS.hour[1])}
        min={RULE_LIMITS.hour[0]}
        max={RULE_LIMITS.hour[1]}
        step={0.25}
        format={clock}
        onCommit={(next) => setDay({ hour: next })}
        hint="Mueve el sol: cuanto más bajo, menos luz llega y más largas son las sombras."
      />
      <h3 className="settings__group">Cómo pasa el día</h3>
      <div className="settings__places" role="group" aria-label="Cómo pasa el día">
        {PACES.map(({ name, pace: each }) => (
          <button
            key={name}
            type="button"
            aria-pressed={pace === each}
            onClick={() => setDay({ pace: each })}
          >
            {name}
          </button>
        ))}
      </div>
      <Slider
        label="Un día entero dura"
        value={length}
        min={LENGTHS[0]}
        max={LENGTHS[1]}
        step={1}
        format={(minutes) =>
          pace === 0
            ? 'Está parado'
            : pace < paceOf(LENGTHS[1])
              ? 'Más de una hora'
              : `${minutes.toLocaleString('es', { maximumFractionDigits: 1 })} min`
        }
        onCommit={(minutes) => setDay({ pace: paceOf(minutes) })}
        hint="Solo corre el cielo: las baterías se cargan y se gastan a su ritmo de siempre."
      />
      <h3 className="settings__group">Dónde está el laboratorio</h3>
      <CitySearch id="lab-city" shown={place?.name ?? 'En ningún sitio'} onChoose={settleIn} />
      <div className="settings__places" role="group" aria-label="Dónde está">
        <button type="button" aria-pressed={place === null} onClick={() => settleIn(null)}>
          Ningún sitio
        </button>
        {NO_CITIES.map((familiar) => (
          <button
            key={familiar.name}
            type="button"
            aria-pressed={familiar.name === place?.name}
            onClick={() => settleIn(familiar)}
          >
            {familiar.name.split(',')[0]}
          </button>
        ))}
        <button type="button" onClick={goToday}>
          Ahora mismo
        </button>
      </div>
      {place ? (
        <>
          <label className="settings__field">
            <span className="settings__label">Fecha</span>
            <input
              type="date"
              min="1800-01-01"
              max="2050-12-31"
              value={date}
              onChange={(event) => event.target.value && setDay({ date: event.target.value })}
            />
          </label>
          <p className="settings__note">
            <SunHours place={place} date={date} /> El norte está al fondo de la nave.
          </p>
        </>
      ) : (
        <p className="settings__note">
          Sin sitio, el sol sale a las 6 y se pone a las 18 todos los días. «Ahora mismo» pone la
          fecha y la hora de verdad.
        </p>
      )}
      <h3 className="settings__group">Tiempo</h3>
    </>
  );
}
