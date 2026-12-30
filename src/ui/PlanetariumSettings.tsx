import { useEffect, useMemo, useState } from 'react';
import { describePhase } from '@/state/astronomy';
import {
  changeSky,
  momentOf,
  PACES,
  FAMILIAR_PLACES,
  FAMOUS_ECLIPSES,
  goNow,
  goToEclipse,
  keepLive,
  moveTo,
  NAMELESS,
  setMoment,
  sunHours,
  usePlanetarium,
} from '@/state/planetariumStore';
import { useWorldStore } from '@/state/worldStore';
import type { Place } from '@/systems/astronomy/cities';
import { angleBetween, coverOf, depthOf } from '@/systems/astronomy/eclipses';
import {
  altitudeOf,
  daysOf,
  horizonAt,
  moonPhase,
  moonShade,
  sunAndMoonFrom,
  sunAt,
} from '@/systems/astronomy/ephemeris';
import { closeSettings } from '@/state/settingsStore';
import { CitySearch } from './CitySearch';
import { SkySearch } from './SkySearch';
import { Slider } from './Slider';

const clock = (hour: number) => {
  const minutes = Math.floor(hour * 60 + 1e-3) % 1440;
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
};

function parallel(latitude: number): string {
  const degrees = `${Math.abs(latitude).toLocaleString('es', { maximumFractionDigits: 1 })}°`;
  return latitude === 0 ? 'Ecuador' : `${degrees} ${latitude > 0 ? 'norte' : 'sur'}`;
}

function sunText(altitude: number): string {
  const degrees = `${Math.abs(Math.round(altitude))}°`;
  if (altitude >= 0) return `Es de día: el Sol está a ${degrees} de altura`;
  return `${altitude > -18 ? 'Crepúsculo' : 'Noche cerrada'}: el Sol está ${degrees} bajo el horizonte`;
}

/** Si ahora mismo hay un eclipse, cuánto. */
function eclipseText(days: number, place: Place): string {
  const { sun, moon } = sunAndMoonFrom(days, place);
  const covered = coverOf(sun.size, moon.size, angleBetween(sun.way, moon.way));
  const shade = moonShade(days);
  const depth = shade ? depthOf(shade) : 0;
  const share = (part: number) =>
    `${(part * 100).toLocaleString('es', { maximumFractionDigits: 1 })} %`;
  if (covered > 0) return `. Eclipse de Sol: tapado el ${share(covered)}`;
  if (depth > 0) return `. Eclipse de Luna: el ${share(depth)}, en la sombra de la Tierra`;
  return '';
}

/** Los ajustes se cierran para verlo. */
function watch(body: 'sun' | 'moon', other?: (typeof FAMOUS_ECLIPSES)[number]): void {
  closeSettings();
  goToEclipse(body, other);
}

/** A qué horas sale y se pone el Sol ese día. */
function SunHours({ date, place }: { date: string; place: Place }) {
  const { rise, set } = useMemo(
    () => sunHours(usePlanetarium.getState().days, place),
    // Buscarlas cuesta: solo cambian con el día y el sitio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [date, place],
  );
  if (rise === null && set === null) return <>El Sol no sale ni se pone ese día.</>;
  return (
    <>
      El Sol {rise === null ? 'no sale' : `sale a las ${clock(rise)}`} y{' '}
      {set === null ? 'no se pone' : `se pone a las ${clock(set)}`} ese día.
    </>
  );
}

/** Días desde el año 2000 en este momento, mirado cada segundo. */
function useNow(): number {
  const [now, setNow] = useState(() => daysOf(new Date()));
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(daysOf(new Date()));
      // Fuera de la cúpula nadie más mueve el cielo.
      keepLive();
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

const VIEWS = [
  ['figures', 'Figuras de las constelaciones'],
  ['names', 'Nombres'],
  ['ecliptic', 'Eclíptica: el camino del Sol, la Luna y los planetas'],
  ['air', 'Atmósfera: sin ella, las estrellas se ven también de día'],
] as const;

/** Mandos de la cúpula: qué día, a qué hora y desde qué sitio se mira el cielo. */
export function PlanetariumSettings() {
  const sky = usePlanetarium();
  const { days, place, pace } = sky;
  const { date, hour } = momentOf(days, place);
  const now = momentOf(useNow(), place);
  const horizon = horizonAt(days, place.latitude, place.longitude);
  const host = useWorldStore(({ world }) => (sky.from ? world.entities[sky.from] : undefined));
  return (
    <>
      {host && (
        <p className="settings__reading">
          Se ve el cielo desde <strong>{host.name}</strong>, en la mesa de órbitas.{' '}
          <button type="button" onClick={() => changeSky({ from: null })}>
            Volver a la Tierra
          </button>
        </p>
      )}
      <p className="settings__reading">
        {sunText(altitudeOf(sunAt(days), horizon))}. Luna{' '}
        <strong>{describePhase(moonPhase(days))}</strong>
        {eclipseText(days, place)}. <SunHours date={date} place={place} />
      </p>
      <SkySearch />
      <CitySearch id="planetarium-city" shown={place.name} onChoose={moveTo} />
      <div className="settings__places" role="group" aria-label="Lugar">
        {FAMILIAR_PLACES.map((familiar) => (
          <button
            key={familiar.name}
            type="button"
            aria-pressed={familiar.name === place.name}
            onClick={() => moveTo(familiar)}
          >
            {familiar.name.split(',')[0]}
          </button>
        ))}
      </div>
      <Slider
        label="Latitud"
        value={place.latitude}
        min={-90}
        max={90}
        step={1}
        format={parallel}
        onCommit={(latitude) => moveTo({ ...place, name: NAMELESS, latitude })}
        hint="La Polar está siempre tan alta como la latitud. Desde el sur no se ve."
      />
      <div className="settings__field">
        <span className="settings__label">
          Ahora mismo allí
          <output>
            {now.date.split('-').reverse().join('/')} · {clock(now.hour)}
          </output>
        </span>
        <div className="settings__places">
          <button type="button" aria-pressed={sky.live} onClick={goNow}>
            Ver el cielo de ahora
          </button>
        </div>
        <small>Sigue el reloj de verdad hasta que cambies la fecha, la hora o el ritmo.</small>
      </div>
      <label className="settings__field">
        <span className="settings__label">Fecha</span>
        <input
          type="date"
          min="1800-01-01"
          max="2050-12-31"
          value={date}
          onChange={(event) => setMoment({ date: event.target.value })}
        />
      </label>
      <Slider
        label={place.zone ? 'Hora' : 'Hora solar'}
        value={hour}
        min={0}
        max={23.75}
        step={0.25}
        format={clock}
        onCommit={(next) => setMoment({ hour: next })}
        hint={
          place.zone
            ? 'La del reloj de esa ciudad, con su horario de verano.'
            : 'A las 12 el Sol está en lo más alto.'
        }
      />
      <h3 className="settings__group">Pasar el tiempo</h3>
      <div className="settings__places" role="group" aria-label="Ritmo del tiempo">
        {PACES.map(({ name }, i) => (
          <button
            key={name}
            type="button"
            aria-pressed={i === pace && !sky.live}
            onClick={() => changeSky({ pace: i })}
          >
            {name}
          </button>
        ))}
      </div>
      <p className="settings__note">
        «Días» salta de uno en uno a la misma hora: así se ve cambiar el cielo con las estaciones.
      </p>
      <h3 className="settings__group">Eclipses</h3>
      <div className="settings__places" role="group" aria-label="Eclipses">
        <button type="button" onClick={() => watch('sun')}>
          Próximo de Sol aquí
        </button>
        <button type="button" onClick={() => watch('moon')}>
          Próximo de Luna aquí
        </button>
        {FAMOUS_ECLIPSES.map((eclipse) => (
          <button key={eclipse.name} type="button" onClick={() => watch('sun', eclipse)}>
            {eclipse.name}
          </button>
        ))}
      </div>
      <p className="settings__note">
        Te lleva a la cúpula, mirando hacia donde será. Mientras el Sol está tapado del todo, el
        tiempo va más despacio.
      </p>
      <h3 className="settings__group">Qué se proyecta</h3>
      {VIEWS.map(([key, label]) => (
        <label key={key} className="settings__check">
          <input
            type="checkbox"
            checked={sky[key]}
            onChange={(event) => changeSky({ [key]: event.target.checked })}
          />
          {label}
        </label>
      ))}
      <p className="settings__note">
        Estrellas: las 5.044 que se ven a simple vista. El Sol y la Luna, cuatro veces más grandes
        de lo que son.
      </p>
    </>
  );
}
