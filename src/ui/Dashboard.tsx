import { useKeyNames, useKeyText } from '@/state/keys';
import { useSessionStore, type Dash } from '@/state/sessionStore';
import { JumpPanel } from './JumpPanel';
import { SprintPanel } from './SprintPanel';

export const decimal = (value: number, digits: number) =>
  value.toLocaleString('es', { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** m a partir de los que tiene sentido una media. */
const ENOUGH = 5;
/** m/s por debajo de los que el consumo no se da por distancia. */
const SLOW = 1;
/** J en un kWh. */
const KWH = 3.6e6;
const HUNDRED_KM = 1e5;

export type Row = readonly [label: string, text: string];

function petrolRows({ speed, distance, used, burning, fuel }: Dash): Row[] {
  const now =
    Math.abs(speed) < SLOW
      ? `${decimal(burning * 3600, 2)} L/h`
      : `${decimal((burning / Math.abs(speed)) * HUNDRED_KM, 1)} L/100 km`;
  const mean = (used / distance) * HUNDRED_KM;
  return [
    ['Ahora gasta', now],
    ['De media', distance > ENOUGH ? `${decimal(mean, 1)} L/100 km` : '—'],
    ['Gastado', used < 1 ? `${decimal(used * 1000, 1)} mL` : `${decimal(used, 2)} L`],
    ['Gasolina', `${decimal(fuel, 2)} L`],
  ];
}

function electricRows({ distance, energy, watts, charge }: Dash): Row[] {
  const mean = (energy / KWH / distance) * HUNDRED_KM;
  return [
    // Al frenar, el motor hace de generador.
    [watts < -10 ? 'Recupera' : 'Ahora gasta', `${decimal(Math.abs(watts) / 1000, 1)} kW`],
    ['De media', distance > ENOUGH ? `${decimal(mean, 1)} kWh/100 km` : '—'],
    ['Gastado', `${decimal(energy / 3600, 1)} Wh`],
    ['Batería', charge === null ? 'sin unir' : `${decimal(charge * 100, 1)} %`],
  ];
}

const NO_AIR = 'Sin aire no arde la gasolina.';
const NO_FUEL =
  'Sin gasolina: baja y acerca un bidón al motor, o vuelve a pie al laboratorio con B.';

/** Por qué no anda, si le falta algo. */
function findTrouble(dash: Dash): string | null {
  const { motors, fuel, charge, choked, rockets, jets, propellers, flight } = dash;
  if (flight?.stalled) return 'El ala ha entrado en pérdida: baja el morro y coge velocidad.';
  if (propellers > 0 && fuel > 0 && !choked) return null;
  if (motors.length === 0 && rockets) return null;
  if (motors.length === 0 && jets !== null) return 'Se ha acabado el queroseno: planea y aterriza.';
  if (propellers > 0 && motors.length === 0) return choked ? NO_AIR : NO_FUEL;
  if (motors.length === 0)
    return 'No tiene motor: coloca uno en la plataforma de detrás. Puede ser de gasolina o eléctrico.';
  const petrol = motors.includes('petrol') && fuel > 0 && !choked;
  const electric = motors.includes('electric') && charge !== null && charge > 0;
  if (petrol || electric) return null;
  if (motors.includes('electric') && charge === null)
    return 'El motor no recibe corriente: únelo con dos cables a una batería.';
  if (motors.includes('electric')) return 'La batería se ha agotado.';
  return choked ? NO_AIR : NO_FUEL;
}

const LACKS = {
  tail: 'No lleva cola: nada sujeta el morro.',
  ailerons: 'Sus alas no tienen alerones: no puede inclinarse para girar.',
  nothing: null,
} as const;

/** Lo que marca el coche que se conduce. */
export function Dashboard() {
  const dash = useSessionStore((state) => state.dash);
  const lapping = useSessionStore((state) => state.rings !== null);
  const onRails = useSessionStore(({ sled }) => sled?.aboard === true);
  const keyOf = useKeyNames();
  const inKeys = useKeyText();
  const gas = useSessionStore((state) => state.gas);
  const isStick = useSessionStore((state) => state.stick !== null);
  if (!dash) return null;
  const { speed, distance, motors, spin, fuel, capacity, charge, rockets } = dash;
  const { propellers, parachutes, flight, jets } = dash;
  const pushers = onRails || jets !== null ? 'motores' : 'cohetes';
  const trouble = onRails ? null : (findTrouble(dash) ?? LACKS[dash.flight?.lacks ?? 'nothing']);
  const rows: Row[] = [
    ...(onRails || (jets !== null && motors.length === 0)
      ? []
      : [['Motor', `${decimal((spin * 60) / (2 * Math.PI), 0)} rpm`] as const]),
    ...(jets === null ? [] : [['Reactores', `${decimal(jets * 100, 0)} % de vueltas`] as const]),
    [
      'Recorrido',
      distance < 1000 ? `${decimal(distance, 0)} m` : `${decimal(distance / 1000, 2)} km`,
    ],
  ];
  return (
    <>
      {dash.jump ? (
        <JumpPanel jump={dash.jump} winged={dash.flight !== null} />
      ) : (
        dash.sprint && !lapping && <SprintPanel sprint={dash.sprint} />
      )}
      <section className="dash" aria-label="Cuadro del coche">
        <p className="dash__speed">
          <strong>{decimal(Math.abs(speed) * 3.6, 0)}</strong> km/h{speed < -0.3 && ' atrás'}
        </p>
        {gas !== null && (
          <>
            <Rows rows={[['Gas', `${decimal(gas * 100, 0)} %`]]} />
            <meter min={0} max={1} value={gas} aria-label="Gas" />
          </>
        )}
        <Rows rows={rows} />
        {flight && (
          <Rows
            rows={[
              ['Altura', `${decimal(flight.altitude, 0)} m`],
              [flight.climb < 0 ? 'Baja' : 'Sube', `${decimal(Math.abs(flight.climb), 1)} m/s`],
            ]}
          />
        )}
        {(motors.includes('petrol') || propellers > 0) && (
          <>
            <Rows rows={petrolRows(dash)} />
            <meter
              min={0}
              max={capacity}
              low={capacity * 0.15}
              value={fuel}
              aria-label="Gasolina"
            />
          </>
        )}
        {motors.includes('electric') && (
          <>
            <Rows rows={electricRows(dash)} />
            <meter min={0} max={1} low={0.15} value={charge ?? 0} aria-label="Batería" />
          </>
        )}
        {rockets !== null && (
          <>
            <Rows
              rows={[
                [
                  pushers === 'motores' ? 'Combustible' : 'Cohetes',
                  `${decimal(rockets * 100, 0)} %`,
                ],
              ]}
            />
            <meter min={0} max={1} low={0.15} value={rockets} aria-label="Combustible" />
          </>
        )}
        {trouble && <p className="dash__alert">{inKeys(trouble)}</p>}
        <p className="dash__keys">
          <kbd>{keyOf('forward')}</kbd> <kbd>{keyOf('back')}</kbd>{' '}
          {gas === null ? 'acelerar y frenar' : 'subir y bajar el gas; a cero, frenar'}{' '}
          {!onRails && !isStick && (
            <>
              <kbd>{keyOf('left')}</kbd> <kbd>{keyOf('right')}</kbd> girar{' '}
            </>
          )}
          <kbd>{keyOf('jump')}</kbd> freno{' '}
          {onRails && (
            <>
              <kbd>{keyOf('rewind')}</kbd> volver a la salida{' '}
            </>
          )}
          {rockets !== null && (
            <>
              <kbd>{keyOf('rockets')}</kbd> {pushers}{' '}
            </>
          )}
          {parachutes > 0 && (
            <>
              <kbd>{keyOf(isStick ? 'chute' : 'parachute')}</kbd> paracaídas{' '}
            </>
          )}
          <kbd>{keyOf('headlights')}</kbd> faros <kbd>{keyOf(isStick ? 'alight' : 'use')}</kbd>{' '}
          bajar
        </p>
        {gas !== null && (
          <p className="dash__keys">
            <kbd>Ratón</kbd>{' '}
            {isStick ? (
              <>
                palanca: adelante baja el morro, atrás lo sube <kbd>{keyOf('rudderLeft')}</kbd>{' '}
                <kbd>{keyOf('rudderRight')}</kbd> timón
              </>
            ) : (
              'va hacia donde miras'
            )}{' '}
            <kbd>{keyOf('look')}</kbd> solo mirar
          </p>
        )}
        {flight && !isStick && (
          <p className="dash__keys">
            En el aire: <kbd>{keyOf('jump')}</kbd> sube el morro <kbd>{keyOf('dive')}</kbd> lo baja
          </p>
        )}
      </section>
    </>
  );
}

export const Rows = ({ rows }: { rows: readonly Row[] }) => (
  <dl>
    {rows.map(([label, text]) => (
      <div key={label}>
        <dt>{label}</dt>
        <dd>{text}</dd>
      </div>
    ))}
  </dl>
);
