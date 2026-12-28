import { describePhase } from '@/state/astronomy';
import {
  changeSky,
  momentOf,
  PACES,
  PLACES_ON_EARTH,
  setMoment,
  usePlanetarium,
} from '@/state/planetariumStore';
import { useWorldStore } from '@/state/worldStore';
import { altitudeOf, horizonAt, moonPhase, sunAt } from '@/systems/astronomy/ephemeris';
import { Slider } from './Slider';

const clock = (hour: number) => {
  const minutes = Math.round(hour * 60) % 1440;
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

const VIEWS = [
  ['figures', 'Figuras de las constelaciones'],
  ['names', 'Nombres'],
  ['ecliptic', 'Eclíptica: el camino del Sol, la Luna y los planetas'],
  ['air', 'Atmósfera: sin ella, las estrellas se ven también de día'],
] as const;

/** Mandos de la cúpula: qué día, a qué hora y desde qué sitio se mira el cielo. */
export function PlanetariumSettings() {
  const sky = usePlanetarium();
  const { days, latitude, pace } = sky;
  const { date, hour } = momentOf(days);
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
        {sunText(altitudeOf(sunAt(days), horizonAt(days, latitude)))}. Luna{' '}
        <strong>{describePhase(moonPhase(days))}</strong>
      </p>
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
        label="Hora solar"
        value={hour}
        min={0}
        max={23.75}
        step={0.25}
        format={clock}
        onCommit={(next) => setMoment({ hour: next })}
        hint="A las 12 el Sol está en lo más alto. En España el reloj va de una a dos horas y media por delante."
      />
      <h3 className="settings__group">Pasar el tiempo</h3>
      <div className="settings__places" role="group" aria-label="Ritmo del tiempo">
        {PACES.map(({ name }, i) => (
          <button
            key={name}
            type="button"
            aria-pressed={i === pace}
            onClick={() => changeSky({ pace: i })}
          >
            {name}
          </button>
        ))}
      </div>
      <p className="settings__note">
        «Días» salta de uno en uno a la misma hora: así se ve cambiar el cielo con las estaciones.
      </p>
      <Slider
        label="Latitud"
        value={latitude}
        min={-90}
        max={90}
        step={1}
        format={parallel}
        onCommit={(next) => changeSky({ latitude: next })}
        hint="La Polar está siempre tan alta como la latitud. Desde el sur no se ve."
      />
      <div className="settings__places" role="group" aria-label="Lugar">
        {PLACES_ON_EARTH.map(({ name, latitude: there }) => (
          <button
            key={name}
            type="button"
            aria-pressed={there === latitude}
            onClick={() => changeSky({ latitude: there })}
          >
            {name}
          </button>
        ))}
      </div>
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
        Estrellas: las 5.044 que se ven a simple vista. El Sol y la Luna, cuatro veces más grandes.
      </p>
    </>
  );
}
